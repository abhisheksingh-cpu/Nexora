"""PocketQA: revocable browser-only capabilities, not account or desktop access."""
import hashlib
import secrets
import uuid
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Header
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, String, select, update
from sqlalchemy.orm import Mapped, mapped_column

from app.api.auth import require_api_key, _expired
from app.api.deps import rate_limit
from app.api.routes import create_run, cancel_run, decide_approval, create_contract_draft, confirm_contract_draft, create_queued_run, create_browser_task
from app.db.tables import Base, RunRow, MembershipRow, current_workspace_id, current_actor_id
from app.models.api import CreateRunRequest, ApprovalDecision, ContractDraftRequest, QueuedRunRequest, BrowserTaskRequest


class PairingRow(Base):
    __tablename__ = "pocket_pairings"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    workspace_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    actor_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class DeviceRow(Base):
    __tablename__ = "pocket_devices"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    workspace_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    name: Mapped[str] = mapped_column(String(60))
    actor_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


manage = APIRouter(prefix="/api/pocket", tags=["PocketQA management"], dependencies=[Depends(require_api_key)])
public = APIRouter(prefix="/api/pocket", tags=["PocketQA pairing"])
_attempts: dict[str, deque] = defaultdict(deque)


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def workspace_clause(model, workspace):
    return model.workspace_id.is_(None) if workspace is None else model.workspace_id == workspace


class Claim(BaseModel):
    code: str = Field(min_length=8, max_length=32)
    name: str = Field(default="My phone", min_length=1, max_length=60)


@manage.post("/pair")
async def pair(request: Request):
    code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(10))
    expires = datetime.now(UTC) + timedelta(minutes=2)
    async with request.app.state.sessions() as db:
        db.add(PairingRow(id=digest(code), workspace_id=current_workspace_id.get() or "legacy", actor_id=current_actor_id.get(), expires_at=expires))
        await db.commit()
    return {"code": code, "expires_at": expires.isoformat(), "expires_in": 120}


@manage.get("/devices")
async def devices(request: Request):
    async with request.app.state.sessions() as db:
        rows = (await db.execute(select(DeviceRow).where(workspace_clause(DeviceRow, current_workspace_id.get() or "legacy")))).scalars().all()
    return [{"id": row.id, "name": row.name, "expires_at": row.expires_at.isoformat(),
             "active": row.revoked_at is None and not _expired(row.expires_at)} for row in rows]


@manage.delete("/devices/{device_id}")
async def revoke(device_id: str, request: Request):
    async with request.app.state.sessions() as db:
        result = await db.execute(update(DeviceRow).where(DeviceRow.id == device_id,
            workspace_clause(DeviceRow, current_workspace_id.get() or "legacy")).values(revoked_at=datetime.now(UTC)))
        if not result.rowcount:
            raise HTTPException(404, "Device not found")
        await db.commit()
    return {"revoked": True}


@public.post("/claim")
async def claim(body: Claim, request: Request):
    # Single-process deployment: bounded attempts keyed by actual peer, not spoofable headers.
    now = datetime.now(UTC)
    peer = request.client.host if request.client else "unknown"
    if len(_attempts) > 4096:
        for key in list(_attempts):
            if not _attempts[key] or (now - _attempts[key][-1]).total_seconds() > 60:
                del _attempts[key]
    attempts = _attempts[peer]
    while attempts and (now - attempts[0]).total_seconds() > 60:
        attempts.popleft()
    if len(attempts) >= 5:
        raise HTTPException(429, "Too many pairing attempts. Wait one minute.")
    attempts.append(now)
    code = body.code.upper().replace(" ", "").replace("-", "")
    token = secrets.token_urlsafe(32)
    device_id = uuid.uuid4().hex
    expires = now + timedelta(hours=12)
    async with request.app.state.sessions() as db:
        row = await db.get(PairingRow, digest(code))
        if row is None or row.claimed_at or _expired(row.expires_at):
            raise HTTPException(401, "Invalid, used, or expired pairing code")
        consumed = await db.execute(update(PairingRow).where(PairingRow.id == row.id,
            PairingRow.claimed_at.is_(None), PairingRow.expires_at > now).values(claimed_at=now).execution_options(synchronize_session=False))
        if not consumed.rowcount:
            raise HTTPException(401, "Pairing code already used")
        db.add(DeviceRow(id=device_id, token_hash=digest(token), workspace_id=row.workspace_id,
            name=body.name.strip() or "My phone", actor_id=row.actor_id, expires_at=expires))
        await db.commit()
    return {"token": token, "device_id": device_id, "expires_at": expires.isoformat()}


async def device_auth(request: Request):
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer ") or len(header) > 200:
        raise HTTPException(401, "Pair this phone first")
    async with request.app.state.sessions() as db:
        device = (await db.execute(select(DeviceRow).where(DeviceRow.token_hash == digest(header[7:])))).scalar_one_or_none()
        if device is None or device.revoked_at or _expired(device.expires_at):
            raise HTTPException(401, "Device pairing expired or was revoked")
        workspace = device.workspace_id
        actor = device.actor_id
        if workspace and workspace != "legacy":
            member = (await db.execute(select(MembershipRow).where(MembershipRow.workspace_id == workspace, MembershipRow.user_id == actor, MembershipRow.role.in_(("owner", "admin", "member"))))).scalar_one_or_none()
            if member is None:
                raise HTTPException(401, "The paired workspace membership no longer permits execution")
    request.state.pocket_workspace = workspace
    marker = current_workspace_id.set(workspace)
    actor_marker = current_actor_id.set(actor)
    try:
        yield
    finally:
        current_actor_id.reset(actor_marker)
        current_workspace_id.reset(marker)


device = APIRouter(prefix="/api/pocket/remote", tags=["PocketQA browser capability"], dependencies=[Depends(device_auth)])


async def owned(run_id: str, request: Request):
    async with request.app.state.sessions() as db:
        row = (await db.execute(select(RunRow).where(RunRow.id == run_id,
            workspace_clause(RunRow, request.state.pocket_workspace)))).scalar_one_or_none()
    if row is None:
        raise HTTPException(404, "Run not found")
    return row


@device.get("/runs")
async def runs(request: Request):
    async with request.app.state.sessions() as db:
        rows = (await db.execute(select(RunRow).where(workspace_clause(RunRow, request.state.pocket_workspace))
            .order_by(RunRow.created_at.desc()).limit(20))).scalars().all()
    return [{"id": row.id, "goal": row.goal, "status": row.status, "url": row.url, "run_kind": row.run_kind} for row in rows]


@device.post("/runs", status_code=202, dependencies=[Depends(rate_limit)])
async def start(body: CreateRunRequest, request: Request):
    # Same SSRF, demo restrictions, action gates, and concurrency bounds as desktop.
    if body.credentials:
        raise HTTPException(422, "Send credentials from the desktop, not the companion")
    if not request.app.state.settings.demo_mode:
        raise HTTPException(403, "Review and confirm a contract before live execution")
    body = body.model_copy(update={"max_steps": min(body.max_steps or 10, 20)})
    return await create_run(body, request, request.app.state.manager)


@device.get("/runs/{run_id}")
async def detail(run_id: str, request: Request):
    await owned(run_id, request)
    return await request.app.state.repo.get_run(run_id)


@device.post("/runs/{run_id}/cancel")
async def stop(run_id: str, request: Request):
    await owned(run_id, request)
    return await cancel_run(run_id, request, request.app.state.manager, request.app.state.repo)


@device.get("/runs/{run_id}/approval")
async def pending(run_id: str, request: Request):
    await owned(run_id, request)
    return request.app.state.gate.pending(run_id)


@device.post("/runs/{run_id}/approval")
async def approve(run_id: str, body: ApprovalDecision, request: Request):
    await owned(run_id, request)
    return await decide_approval(run_id, body, request, request.app.state.gate, request.app.state.repo)


@device.get("/runs/{run_id}/steps/{index}/screenshot")
async def screenshot(run_id: str, index: int, request: Request):
    await owned(run_id, request)
    png = await request.app.state.repo.get_screenshot(run_id, index)
    if png is None:
        raise HTTPException(404, "Screenshot not captured yet")
    return Response(png, media_type="image/png", headers={"Cache-Control": "no-store"})


@device.post("/contract-draft", dependencies=[Depends(rate_limit)])
async def draft(body: ContractDraftRequest, request: Request):
    return await create_contract_draft(body, request)


@device.post("/contract-drafts/{draft_id}/confirm")
async def confirm(draft_id: str, request: Request):
    return await confirm_contract_draft(draft_id, request)


@device.post("/runs/queued", status_code=202, dependencies=[Depends(rate_limit)])
async def queued(body: QueuedRunRequest, request: Request, idempotency_key: str = Header(alias="Idempotency-Key", min_length=1, max_length=128)):
    return await create_queued_run(body, request, idempotency_key, request.app.state.repo)


@device.post("/browser-tasks", status_code=202, dependencies=[Depends(rate_limit)])
async def start_browser_task(body: BrowserTaskRequest, request: Request):
    # Revocable capability restores the same initiating actor/workspace. Reuse
    # desktop policy, execution lease, SSRF guard and approval gate unchanged.
    return await create_browser_task(body, request, request.app.state.manager)

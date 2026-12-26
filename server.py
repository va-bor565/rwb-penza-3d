import asyncio
import json
import os
import random
import time
import uuid
from aiohttp import web, WSMsgType

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
PROFILES_FILE = os.path.join(BASE_DIR, "profiles.json")


def load_profiles() -> dict:
    if os.path.exists(PROFILES_FILE):
        try:
            with open(PROFILES_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict):
                    return data
        except Exception:
            pass
    return {"вадик": {"balance": 10000, "earned": 10000, "fines": 0, "picked": 0, "broken": 0}}


def save_profiles(profs: dict):
    try:
        with open(PROFILES_FILE, "w", encoding="utf-8") as f:
            json.dump(profs, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


saved_profiles = load_profiles()
last_profile_save = 0.0


def profile_key(name: str) -> str:
    return str(name or "").strip().lower()


def get_or_create_profile(name: str) -> dict:
    k = profile_key(name)
    if k not in saved_profiles:
        saved_profiles[k] = {"balance": 0, "earned": 0, "fines": 0, "picked": 0, "broken": 0}
    return saved_profiles[k]

DEFAULT_NAMES = [
    "Иван", "Максим", "Артём", "Даня", "Никита",
    "Серёга", "Лёха", "Вова", "Саня", "Кирилл",
    "Дима", "Егор", "Рома", "Илья", "Костя",
]

players = {}          # id -> dict
sockets = {}          # id -> WebSocketResponse
world_state = {
    "lift_floor": 1,
    "lift_target": 1,
    "lift_y": 0.0,
    "lift_moving": False,
    "gofra_counts": [0, 0, 0, 0],
    "events": [],
    "npc_dead": {},  # "supervisor:<name>" | "gbr" -> unix timestamp
}


def pruned_npc_dead() -> dict:
    now = time.time()
    alive_keys = []
    out = {}
    for k, ts in list(world_state["npc_dead"].items()):
        ttl = 90.0 if k.startswith("supervisor:") else 55.0
        elapsed = now - float(ts)
        if elapsed >= ttl:
            alive_keys.append(k)
        elif elapsed >= 0:
            out[k] = round(elapsed, 2)
    for k in alive_keys:
        world_state["npc_dead"].pop(k, None)
    return out

LIFT_FLOOR_Y = {1: 0.0, 2: 3.6, 3: 7.2}
LIFT_SPEED = 2.4
lift_task = None


async def broadcast(payload: dict, exclude: str | None = None):
    if not sockets:
        return
    msg = json.dumps(payload, ensure_ascii=False)
    dead = []
    for pid, ws in list(sockets.items()):
        if pid == exclude:
            continue
        try:
            await ws.send_str(msg)
        except Exception:
            dead.append(pid)
    for pid in dead:
        sockets.pop(pid, None)
        players.pop(pid, None)


def add_event(text: str, kind: str = "info"):
    ev = {
        "id": str(uuid.uuid4())[:8],
        "text": text,
        "kind": kind,
        "ts": time.time(),
    }
    world_state["events"].append(ev)
    if len(world_state["events"]) > 25:
        world_state["events"] = world_state["events"][-25:]
    return ev


async def animate_lift(target_floor: int):
    global lift_task
    target_y = LIFT_FLOOR_Y.get(target_floor, 0.0)
    world_state["lift_target"] = target_floor
    world_state["lift_moving"] = True
    await broadcast({
        "type": "lift",
        "floor": world_state["lift_floor"],
        "target": target_floor,
        "y": world_state["lift_y"],
        "moving": True,
    })

    try:
        dt = 0.05
        last_sent = 0.0
        while abs(world_state["lift_y"] - target_y) > 0.015:
            diff = target_y - world_state["lift_y"]
            step = LIFT_SPEED * dt
            if abs(diff) <= step:
                world_state["lift_y"] = target_y
            else:
                world_state["lift_y"] += step if diff > 0 else -step
            now = time.monotonic()
            if now - last_sent > 0.08:
                await broadcast({
                    "type": "lift",
                    "floor": world_state["lift_floor"],
                    "target": target_floor,
                    "y": round(world_state["lift_y"], 3),
                    "moving": True,
                })
                last_sent = now
            await asyncio.sleep(dt)

        world_state["lift_y"] = target_y
        world_state["lift_floor"] = target_floor
        world_state["lift_moving"] = False
        await broadcast({
            "type": "lift",
            "floor": target_floor,
            "target": target_floor,
            "y": target_y,
            "moving": False,
        })
    except asyncio.CancelledError:
        pass


def public_player_snapshot(p: dict) -> dict:
    return {
        "id": p["id"],
        "name": p["name"],
        "x": p["x"],
        "y": p["y"],
        "z": p["z"],
        "yaw": p["yaw"],
        "pitch": p["pitch"],
        "floor": p["floor"],
        "block": p["block"],
        "balance": p["balance"],
        "picked": p["picked"],
        "broken": p["broken"],
        "scanning": p["scanning"],
        "laserEnd": p["laserEnd"],
        "holdingCart": p["holdingCart"],
        "holdingItem": p["holdingItem"],
        "cart": p["cart"],
        "walkSpeed": p["walkSpeed"],
        "shirtTint": p["shirtTint"],
    }


async def ws_handler(request: web.Request):
    global lift_task
    ws = web.WebSocketResponse(heartbeat=25)
    await ws.prepare(request)

    pid = str(uuid.uuid4())[:8]
    name = f"{random.choice(DEFAULT_NAMES)}_{random.randint(10, 99)}"
    shirt_tints = ["#5e1699", "#6c1fb0", "#4f1482", "#7426b8"]

    spawn_offset = (len(players) % 5 - 2) * 1.15
    p = {
        "id": pid,
        "name": name,
        "x": round(spawn_offset, 2),
        "y": 0.0,
        "z": 13.0,
        "yaw": 0.0,
        "pitch": 0.0,
        "floor": 1,
        "block": "АТРИУМ",
        "balance": 0,
        "picked": 0,
        "broken": 0,
        "scanning": False,
        "laserEnd": None,
        "holdingCart": False,
        "holdingItem": None,
        "cart": {
            "x": round(spawn_offset + 1.1, 2),
            "y": 0.0,
            "z": 11.8,
            "yaw": 0.0,
            "itemCount": 0,
            "items": [],
        },
        "walkSpeed": 0.0,
        "shirtTint": random.choice(shirt_tints),
    }

    players[pid] = p
    sockets[pid] = ws

    await ws.send_str(json.dumps({
        "type": "welcome",
        "id": pid,
        "player": public_player_snapshot(p),
        "players": [public_player_snapshot(other) for oid, other in players.items() if oid != pid],
        "world": {
            **world_state,
            "npc_dead_elapsed": pruned_npc_dead(),
        },
    }, ensure_ascii=False))

    ev = add_event(f"{name} вышел на смену", "join")
    await broadcast({
        "type": "player_join",
        "player": public_player_snapshot(p),
        "event": ev,
    }, exclude=pid)

    try:
        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                try:
                    data = json.loads(msg.data)
                except json.JSONDecodeError:
                    continue

                mtype = data.get("type")
                if mtype == "state":
                    for k in ("x", "y", "z", "yaw", "pitch", "floor", "block",
                              "balance", "picked", "broken", "scanning", "laserEnd",
                              "holdingCart", "holdingItem", "cart", "walkSpeed"):
                        if k in data:
                            p[k] = data[k]
                    # Persist money & shift stats by player name (respect 1.2s grace right after rename!)
                    now_t = time.monotonic()
                    if now_t >= p.get("rename_grace", 0.0):
                        prof = get_or_create_profile(p["name"])
                        for pk in ("balance", "picked", "broken"):
                            if pk in data:
                                prof[pk] = int(data[pk])
                        if "earned" in data:
                            prof["earned"] = int(data["earned"])
                        if "fines" in data:
                            prof["fines"] = int(data["fines"])
                        global last_profile_save
                        if now_t - last_profile_save > 2.0:
                            last_profile_save = now_t
                            save_profiles(saved_profiles)
                    await broadcast({
                        "type": "player_state",
                        "id": pid,
                        "state": {
                            "x": p["x"],
                            "y": p["y"],
                            "z": p["z"],
                            "yaw": p["yaw"],
                            "pitch": p["pitch"],
                            "floor": p["floor"],
                            "block": p["block"],
                            "balance": p["balance"],
                            "picked": p["picked"],
                            "broken": p["broken"],
                            "scanning": p["scanning"],
                            "laserEnd": p["laserEnd"],
                            "holdingCart": p["holdingCart"],
                            "holdingItem": p["holdingItem"],
                            "cart": p["cart"],
                            "walkSpeed": p["walkSpeed"],
                            "name": p["name"],
                        },
                    }, exclude=pid)

                elif mtype == "rename":
                    new_name = str(data.get("name", "")).strip()[:20]
                    if new_name:
                        old_name = p["name"]
                        p["name"] = new_name
                        p["rename_grace"] = time.monotonic() + 1.2
                        prof = get_or_create_profile(new_name)
                        p["balance"] = prof["balance"]
                        p["picked"] = prof["picked"]
                        p["broken"] = prof["broken"]
                        await ws.send_str(json.dumps({
                            "type": "profile_loaded",
                            "name": new_name,
                            "profile": prof,
                        }, ensure_ascii=False))
                        ev = add_event(f"{old_name} → теперь {new_name}", "info")
                        await broadcast({
                            "type": "player_rename",
                            "id": pid,
                            "name": new_name,
                            "event": ev,
                        })

                elif mtype == "call_lift":
                    target = int(data.get("floor", 1))
                    if target in (1, 2, 3) and (target != world_state["lift_target"] or not world_state["lift_moving"]):
                        if lift_task and not lift_task.done():
                            lift_task.cancel()
                        lift_task = asyncio.create_task(animate_lift(target))

                elif mtype == "gofra_dump":
                    idx = int(data.get("gofraIndex", 0))
                    count = max(0, int(data.get("count", 0)))
                    earned = int(data.get("earned", 0))
                    if 0 <= idx < len(world_state["gofra_counts"]):
                        world_state["gofra_counts"][idx] = min(60, world_state["gofra_counts"][idx] + count)
                    ev = add_event(f"{p['name']} высыпал {count} шт. в гофру #{idx + 1} (+{earned} ₽)", "money")
                    await broadcast({
                        "type": "gofra_update",
                        "gofraCounts": world_state["gofra_counts"],
                        "event": ev,
                    })

                elif mtype == "fine":
                    amount = int(data.get("amount", 0))
                    item_name = str(data.get("itemName", "товар"))[:32]
                    reason = str(data.get("reason", "бой"))[:32]
                    ev = add_event(f"{p['name']} словил штраф -{amount} ₽ ({item_name}: {reason})", "fine")
                    await broadcast({
                        "type": "feed_event",
                        "event": ev,
                    })

                elif mtype == "chat":
                    text = str(data.get("text", "")).strip()[:120]
                    if text:
                        ev = add_event(f"{p['name']}: {text}", "chat")
                        await broadcast({
                            "type": "feed_event",
                            "event": ev,
                        })

                elif mtype == "shoot_player":
                    target_id = str(data.get("targetId", ""))
                    if target_id in players:
                        ev = add_event(f"{p['name']} подстрелил {players[target_id]['name']}!", "fine")
                        await broadcast({
                            "type": "player_shot",
                            "shooterId": pid,
                            "targetId": target_id,
                            "event": ev,
                        })

                elif mtype == "npc_kill":
                    target_type = str(data.get("targetType", ""))
                    npc_name = str(data.get("name", ""))[:32]
                    if target_type in ("supervisor", "gbr"):
                        key = f"supervisor:{npc_name}" if target_type == "supervisor" else "gbr"
                        world_state["npc_dead"][key] = time.time()
                        label = npc_name if target_type == "supervisor" else "ГБР"
                        ev = add_event(f"{p['name']} подстрелил: {label}!", "fine")
                        await broadcast({
                            "type": "npc_kill",
                            "killerId": pid,
                            "targetType": target_type,
                            "name": npc_name,
                            "event": ev,
                        }, exclude=pid)

                elif mtype == "gbr_state":
                    await broadcast({
                        "type": "gbr_state",
                        "senderId": pid,
                        "x": round(float(data.get("x", 0.0)), 2),
                        "y": round(float(data.get("y", 0.0)), 2),
                        "z": round(float(data.get("z", 0.0)), 2),
                        "yaw": round(float(data.get("yaw", 0.0)), 3),
                        "walkSpeed": round(float(data.get("walkSpeed", 0.0)), 2),
                        "panic": bool(data.get("panic", False)),
                        "deadState": str(data.get("deadState", "alive"))[:16],
                        "bubbleText": str(data.get("bubbleText", ""))[:96],
                    }, exclude=pid)

            elif msg.type in (WSMsgType.ERROR, WSMsgType.CLOSE):
                break
    finally:
        sockets.pop(pid, None)
        removed = players.pop(pid, None)
        if removed:
            ev = add_event(f"{removed['name']} закончил смену", "leave")
            await broadcast({
                "type": "player_leave",
                "id": pid,
                "event": ev,
            })

    return ws


async def index_handler(_request: web.Request):
    return web.FileResponse(os.path.join(PUBLIC_DIR, "index.html"))


def create_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", index_handler)
    app.router.add_get("/ws", ws_handler)
    app.router.add_static("/", PUBLIC_DIR, show_index=False)
    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"WB Mezzanine Simulator server running at http://localhost:{port}")
    web.run_app(create_app(), host="0.0.0.0", port=port, print=None)

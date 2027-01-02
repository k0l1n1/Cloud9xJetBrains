"""What sets a team apart. Compare each pattern with other teams on the same agent, map and side."""

import math
import re
import tempfile
from functools import lru_cache
from pathlib import Path
from threading import Lock

import duckdb

from app.analytics import CAST, KILL, library
from app.grid import Row

RADIUS = (
    500  # cm around the spot. The same radius counts the subject and every other team.
)
REACH = 2000  # cm. A response cast from within 20 m of the spot.
TRIED = 8  # rounds needed on each side of a with/without comparison
TEAM_ROUNDS = 12
TEAMS = 4
PRIOR = 20

CLASSES = {
    "setup": "trapwire spycam alarmbot turret sonicsensor barriermesh trademark razorvine shear interceptor chokehold nanoswarm",
    "recon": "reconbolt owldrone haunt prowler stealthdrone trailblazer wingman zeropoint boombot",
    "smoke": "darkcover toxicscreen poisoncloud skysmoke nebula nebuladissipate stars ruse cove hightide cascade cloudburst",
    "flash": "paranoia flashpoint flashdrive curveball guidinglight blindside leer dizzy arcrose",
    "deny": "snakebite incendiary moshpit paintshells shockbolt fragment aftershock hothands blaze guidedsalvo seize gravnet "
    "sloworb barrierorb specialdelivery faultline relaybolt undercut novapulse gravitywell saturate meddle stormsurge",
    "move": "highgear shroudedstep gatecrash blastpack tailwind updraft refract lightspeed fastlane fakeout rendezvous crosscut",
}
LOOKUP = {name: kind for kind, names in CLASSES.items() for name in names.split()}
# The event brief asks for placeable utility first, then recon.
WEIGHT = {"setup": 1.2, "recon": 1.1, "move": 0.6, "other": 0.5}


def category(skill: str) -> str:
    return LOOKUP.get(re.sub(r"[^a-z0-9]", "", skill.lower()), "other")


# Keyed by what the scouted team does and the side they do it on.
# Each entry has interpretation, action, alternative, risk, drill, then our useful ability classes.
PLANS: dict[tuple[str, str], tuple[str, str, str, str, str, tuple[str, ...]]] = {
    ("setup", "defender"): (
        "{who} anchors with {skill}{where}{when}.",
        "Check for {skill} cast{near} with utility before anyone crosses.",
        "Show presence here, then finish on the other side of the map.",
        "Clearing it tells them where you are.",
        "Five reps. Clear the {skill} spot, pause, then enter with a trade pair.",
        ("recon", "deny"),
    ),
    ("setup", "attacker"): (
        "{who} uses {skill}{where}{when}, often to watch the flank.",
        "Check for {skill} cast{near} before sending a solo flank.",
        "Trigger it on purpose to pull a player off the hit.",
        "Holding the flank player back weakens the retake.",
        "Retake three ways with no flank, a late flank and a fake flank.",
        ("recon", "deny"),
    ),
    ("recon", "defender"): (
        "{who} looks for information with {skill}{where}{when}.",
        "Stay out of the scan until {skill} is used, then take the space.",
        "Let one player be seen and group somewhere else.",
        "Waiting gives defenders time to rotate.",
        "Hold for the {skill} cue, then hit within five seconds.",
        ("smoke", "flash"),
    ),
    ("recon", "attacker"): (
        "{who} uses {skill}{where}{when} to open the round.",
        "Change position once {skill} is used. They act on what it showed.",
        "Leave one player visible and stack the trade behind them.",
        "Giving up the angle concedes the first space.",
        "Call the {skill} cue, reposition, then hold the follow-up hit.",
        ("smoke", "deny"),
    ),
    ("smoke", "defender"): (
        "{who} blocks space with {skill}{where}{when}.",
        "Save the entry for the gap after {skill} fades.",
        "Walk a pair through the smoke behind a flash.",
        "A late hit leaves less time for the plant.",
        "Count the smoke down together, then enter as it fades.",
        ("flash", "recon"),
    ),
    ("smoke", "attacker"): (
        "{who} places {skill}{where}{when}. Treat it as a cue that a hit may follow.",
        "Spend stall utility when {skill} lands, not before.",
        "Fall back early and set up the retake.",
        "The smoke can be a fake. Keep one rotation in hand.",
        "Call the {skill} cue, stall once, then choose to hold or retake.",
        ("deny", "flash"),
    ),
    ("flash", "defender"): (
        "{who} fights for space behind {skill}{where}{when}.",
        "Play the first contact off-angle and trade after {skill}.",
        "Bait the flash with noise, then re-peek together.",
        "Backing off gives up map control.",
        "One player draws the flash, two players swing on the sound cue.",
        ("recon", "smoke"),
    ),
    ("flash", "attacker"): (
        "{who} leads the entry with {skill}{where}{when}.",
        "Turn from {skill} and re-peek as a pair.",
        "Block the entry path with a smoke before the flash.",
        "A pair in one spot is easy to clear with damage.",
        "Dodge the {skill} cue, then trade the first player in.",
        ("deny", "smoke"),
    ),
    ("deny", "defender"): (
        "{who} slows pushes with {skill}{where}{when}.",
        "Draw out {skill} before the real hit.",
        "Commit to the site this ability cannot reach in time.",
        "Two waves use more of the clock.",
        "Fake contact, back off from the {skill}, then hit again.",
        ("recon", "smoke"),
    ),
    ("deny", "attacker"): (
        "{who} clears space with {skill}{where}{when}.",
        "Do not hold the spot {skill} clears. Fight it from range.",
        "Take early space so the clear comes too late.",
        "A deeper hold gives up the first fight.",
        "Swap positions after the {skill} cue and hold the crossfire.",
        ("deny", "smoke"),
    ),
    ("Opening", "defender"): (
        "{who} finds first kills{where}.",
        "Never take first contact{near} alone. Use utility and a trade partner.",
        "Skip the duel and take space on the other side.",
        "Two players here leaves the rest of the map thin.",
        "Flash, swing as a pair, and trade inside one second.",
        ("flash", "recon"),
    ),
    ("Opening", "attacker"): (
        "{who} finds first kills{where}.",
        "Watch the area{near} with a crossfire, never with one player.",
        "Give the space and punish the next step.",
        "A committed crossfire is slow to rotate.",
        "Set the crossfire, take one contact, then fall back.",
        ("deny", "flash"),
    ),
    ("Operator", "defender"): (
        "{who} often starts defense with the Operator.",
        "Smoke the long angle first. Cross only after {who} is located.",
        "Force a close fight with a flash and a fast swing.",
        "Early smokes will be missing from the execute.",
        "Locate, smoke, cross as a pair, then clear the second angle.",
        ("smoke", "flash"),
    ),
    ("Operator", "attacker"): (
        "{who} brings the Operator on attack.",
        "Do not repeat a wide peek. Hold tight angles and change them.",
        "Push with a flash before {who} sets up.",
        "Passive holds give up early space.",
        "Jiggle for the shot, then swing together on the reload.",
        ("flash", "smoke"),
    ),
}
GENERIC = (
    "{who} repeats {skill}{where}{when}.",
    "Use {skill} as a cue and call it out loud.",
    "Change your timing so the cue comes too early for them.",
    "They may hold it back once it is challenged.",
    "Call the cue, respond, then run the round again with new timing.",
    ("recon", "flash"),
)


WHEN = {
    "buy": " before the barriers drop",
    "early": " in the first 20 seconds",
    "mid": " between 20 and 60 seconds",
    "late": " after the 60-second mark",
}


def plan(f: Row, who: str, skill: str) -> Row:
    """Specific wording from recorded facts. An origin is where the caster stood."""
    key = f["kind"] if f["kind"] in ("Opening", "Operator") else f["category"]
    parts = PLANS.get((key, f["side"]), GENERIC)
    place = f["location"].removeprefix("centered ")
    band = f["title"].rsplit(" · ", 1)[-1] if f["kind"] == "Timing" else ""
    words = dict(
        who=who,
        skill=skill,
        where=(" " if place.startswith(("near", "at")) else " from ") + place
        if place
        else "",
        near=(" " if place.startswith(("near", "at")) else " around ") + place
        if place
        else "",
        when=WHEN.get(band, ""),
    )
    names = ("interpretation", "action", "alternative", "risk", "drill")
    return dict(
        zip(names, (t.format(**words) for t in parts[:5]), strict=True),
        counters=list(parts[5]),
    )


def respond(findings: list[Row], tools: list[Row]) -> None:
    """Attach an ability our own roster already uses on the other side of this map."""
    for f in findings:
        side = "attacker" if f["side"] == "defender" else "defender"
        ranked = [
            (
                -f["counters"].index(t["category"]),
                t["hits"] / (t["total"] + PRIOR),
                t["skill"],
                t,
            )
            for t in tools
            if t["side"] == side
            and t["category"] in f["counters"]
            and t["total"] >= 10
            and t["hits"] * 2 >= t["total"]
        ]
        f["answer"] = max(ranked, key=lambda r: r[:3])[3] if ranked else None


def tried(findings: list[Row], rounds: dict[str, Row], state: Path) -> None:
    """What opponents cast near the spot after the habit, and how those rounds ended.

    Rounds whose only suitable cast has no position join neither group.

    Descriptive. Teams choose when to respond, so the split is not an effect size.
    """
    for f in findings:
        f["tried"] = None
    chosen = [
        (i, f)
        for i, f in enumerate(findings)
        if f["spot"] and f["peer"]["label"] in ("Signature", "Lean")
    ]
    if chosen:
        sids = sorted({rounds[r]["sid"] for _, f in chosen for r in f["refs"]})
        refs = [(i, e, *f["spot"], f["side"]) for i, f in chosen for e in f["events"]]
        with duckdb.connect(
            config={
                "threads": 2,
                "memory_limit": "256MB",
                "temp_directory": tempfile.gettempdir(),
            }
        ) as db:
            for table in ("events", "roster"):
                db.read_parquet(
                    [str(state / sid / (table + ".parquet")) for sid in sids]
                ).create_view(table)
            db.execute(
                """create temp table habit as select unnest(?::int[]) i,unnest(?::varchar[]) eid,
                unnest(?::double[]) px,unnest(?::double[]) py,unnest(?::varchar[]) side""",
                [list(col) for col in zip(*refs, strict=True)],
            )
            casts = db.execute(
                """with first as (select i,e.rid,any_value(px) px,any_value(py) py,any_value(h.side) side,min(e.sec) sec
                    from habit h join events e using(eid) group by i,e.rid)
                select i,h.rid,e.target,e.eid,coalesce((e.x-px)**2+(e.y-py)**2<=?,false),e.x is null
                from first h join events e on e.rid=h.rid and e.kind=?
                join roster p on p.rid=e.rid and p.pid=e.actor and p.side<>h.side
                where e.sec>=0 and e.sec>h.sec""",
                [REACH**2, CAST],
            ).fetchall()
        for i, f in chosen:
            wanted = f["counters"]
            suited = [c for c in casts if c[0] == i and category(c[2]) in wanted]
            picked = [c for c in suited if c[4]]
            used = {c[1] for c in picked}
            unknown = {c[1] for c in suited if c[5]} - used
            rest = [r for r in f["refs"] if r not in used and r not in unknown]
            f["tried"] = dict(
                used=len(used),
                won=sum(not rounds[r]["win"] for r in used),
                rest=len(rest),
                rest_won=sum(not rounds[r]["win"] for r in rest),
                unknown=len(unknown),
                refs=sorted(used),
                rest_refs=rest,
                events=[c[3] for c in picked],
            )
    for f in findings:
        f["basis"] = basis(f)


def basis(f: Row) -> str:
    """Why a response is suggested. Familiarity and history are separate claims."""
    t = f["tried"]
    if f["status"] == "Insufficient evidence":
        return "Insufficient evidence"
    if t and min(t["used"], t["rest"]) >= TRIED:
        low, high = difference(t["won"], t["used"], t["rest_won"], t["rest"])
        if low > 0:
            return "Past rounds favor this"
        if high < 0:
            return "Past rounds do not favor this"
    if f.get("answer"):
        return "Our players already use this ability"
    return "Tactical hypothesis"


def wilson(hits: int, total: int) -> tuple[float, float]:
    """95% score interval. Rounds in a series are related, so treat it as a minimum width."""
    if not total:
        return 0.0, 1.0
    z, q = 1.96, hits / total
    mid = q + z * z / (2 * total)
    half = z * math.sqrt(q * (1 - q) / total + z * z / (4 * total * total))
    scale = 1 + z * z / total
    return max(0.0, (mid - half) / scale), min(1.0, (mid + half) / scale)


def difference(a: int, n: int, b: int, m: int) -> tuple[float, float]:
    """95% Newcombe interval for a/n minus b/m."""
    (la, ua), (lb, ub) = wilson(a, n), wilson(b, m)
    p, q = a / n, b / m
    return p - q - math.hypot(p - la, ub - q), p - q + math.hypot(ua - p, q - lb)


def status(f: Row) -> str:
    """Plain evidence level from sample size, other teams and the later window."""
    early, recent = f["discovery"], f["validation"]
    if early["total"] < 10 or early["hits"] < 3:
        return "Insufficient evidence"
    if f["peer"]["label"] not in ("Signature", "Lean"):
        return (
            "Normal for the agent"
            if f["peer"]["label"] == "Common"
            else "Preliminary observation"
        )
    if f["later"] == "Held up":
        return "Recently supported tendency"
    if f["later"] == "Faded":
        # A short recent window can miss a habit by chance.
        low, high = wilson(recent["hits"], recent["total"])
        return (
            "Conflicting evidence"
            if low <= early["rate"] <= high
            else "Potentially outdated tendency"
        )
    return (
        "Supported tendency"
        # Lean habits kept their gap about half the time in docs/MODEL_VALIDATION.md.
        if f["peer"]["label"] == "Signature"
        and early["series"] >= 3
        and early["total"] >= 30
        else "Preliminary observation"
    )


def verdict(hits: int, total: int, rates: list[float]) -> Row:
    """Shrink the earlier-window rate toward other teams before calling it unusual."""
    if len(rates) < TEAMS or not total:
        return dict(
            rate=None, teams=len(rates), above=None, edge=None, label="No peers"
        )
    mean = sum(rates) / len(rates)
    edge = (hits + PRIOR * mean) / (total + PRIOR) - mean
    above = sum(r < hits / total for r in rates)
    label = (
        "Signature"
        if edge >= 0.2 and above >= 0.75 * len(rates)
        else "Lean"
        if edge >= 0.1 and above >= 0.6 * len(rates)
        else "Common"
    )
    return dict(rate=mean, teams=len(rates), above=above, edge=edge, label=label)


def later(f: Row) -> str:
    """Check the held-out series without letting them change the label or the rank."""
    v, peer = f["validation"], f["peer"]
    if peer["rate"] is None or v["total"] < 10:
        return "Untested"
    return "Held up" if v["rate"] - peer["rate"] >= 0.1 else "Faded"


LOCK = Lock()


def league(version: int, area: str, state: Path) -> duckdb.DuckDBPyConnection:
    """Every team's casts, first kills and roles on one map, held in memory and shared."""
    with LOCK:
        return collect(version, area, state)


# One map at a time. Each takes roughly 90 MB, and rebuilding takes about a second.
@lru_cache(maxsize=1)
def collect(version: int, area: str, state: Path) -> duckdb.DuckDBPyConnection:
    games = [g for g in library(version).games if g.map == area]
    db = duckdb.connect(
        config={
            "threads": 4,
            "memory_limit": "384MB",
            "temp_directory": tempfile.gettempdir(),
        }
    )
    for table in ("events", "rounds", "roster"):
        db.read_parquet(
            [
                str(state / s / (table + ".parquet"))
                for s in sorted({g.sid for g in games})
            ]
        ).create_view(table)
    db.execute(
        "create temp table chosen as select unnest(?::varchar[]) gid",
        [[g.gid for g in games]],
    )
    db.execute(
        """create table roles as select gid,rid,team,pid,side,agent,items is not null known,
        coalesce(list_contains(items,'operator'),false) held
        from roster join rounds using(rid) join chosen using(gid)"""
    )
    db.execute(
        """create table casts as select p.gid,e.rid,p.team,p.pid,p.side,p.agent,e.target,e.x,e.y,e.sec,
        case when sec<0 then 'buy' when sec<20 then 'early' when sec<60 then 'mid' else 'late' end band,
        row_number() over(partition by e.rid,e.actor order by e.stamp,e.seq,e.ordinal) place
        from events e join roles p on p.rid=e.rid and p.pid=e.actor where e.kind=?""",
        [CAST],
    )
    db.execute(
        """create table opens as select p.gid,f.rid,p.team,p.side,p.agent,f.x,f.y from (
            select rid,actor,x,y from events where kind=?
            qualify row_number() over(partition by rid order by stamp,seq,ordinal)=1
        ) f join roles p on p.rid=f.rid and p.pid=f.actor""",
        [KILL],
    )
    for view in ("events", "rounds", "roster"):
        db.execute("drop view " + view)
    return db


def compare(
    found: list[Row], pairs: list[tuple[str, str]], area: str, version: int, state: Path
) -> list[list[float]]:
    """Per-team rates for each pattern among teams with enough rounds on that agent."""
    if not found or not pairs:
        return [[] for _ in found]
    cols: list[list[object]] = [[] for _ in range(9)]
    for i, f in enumerate(found):
        skill, band, second = f["title"], "", ""
        if f["kind"] == "Timing":
            skill, band = skill.rsplit(" · ", 1)
        elif f["kind"] == "Sequence":
            skill, second = skill.split(" → ", 1)
        x, y = f["spot"] or (None, None)
        entry = (i, f["kind"], f["side"], f["agent"], skill, band, second, x, y)
        for col, item in zip(cols, entry, strict=True):
            col.append(item)
    # A cursor has its own temporary tables, so two reports can share the data safely.
    with league(version, area, state).cursor() as db:
        db.execute(
            "create temp table picked as select unnest(?::varchar[]) gid,unnest(?::varchar[]) team",
            [[p[0] for p in pairs], [p[1] for p in pairs]],
        )
        db.execute(
            """create temp table wanted as select unnest(?::int[]) i,unnest(?::varchar[]) kind,
            unnest(?::varchar[]) side,unnest(?::varchar[]) agent,unnest(?::varchar[]) skill,unnest(?::varchar[]) band,
            unnest(?::varchar[]) follow,unnest(?::double[]) px,unnest(?::double[]) py""",
            cols,
        )
        db.execute(
            """create temp table pool as select rid,team,side,agent,known,held
            from roles join picked using(gid,team)
            where (side,agent) in (select side,agent from wanted)"""
        )
        totals = db.execute(
            """select side,agent,team,count(distinct rid),count(distinct rid) filter(where known)
            from pool group by all"""
        ).fetchall()
        hits = db.execute(
            """with mine as (select c.* from casts c join picked using(gid,team)
                where (side,agent,target) in (select side,agent,skill from wanted union select side,agent,follow from wanted)),
            duo as (select a.rid,a.team,a.side,a.agent,a.target one,b.target two from mine a
                join mine b on a.rid=b.rid and a.pid=b.pid and a.place=1 and b.place=2 where a.sec<20 and b.sec<20),
            first as (select o.* from opens o join picked using(gid,team))
            select i,team,count(distinct rid) from (
                select i,team,rid from wanted w join mine c on w.side=c.side and w.agent=c.agent and c.target=w.skill
                    where w.kind='Timing' and c.band=w.band
                union all select i,team,rid from wanted w join mine c on w.side=c.side and w.agent=c.agent and c.target=w.skill
                    where w.kind='Origin' and (c.x-px)**2+(c.y-py)**2<=?
                union all select i,team,rid from wanted w join duo d using(side,agent)
                    where w.kind='Sequence' and d.one=w.skill and d.two=w.follow
                union all select i,team,rid from wanted w join first o using(side,agent)
                    where w.kind='Opening' and (o.x-px)**2+(o.y-py)**2<=?
                union all select i,team,rid from wanted w join pool p using(side,agent)
                    where w.kind='Operator' and p.held
            ) group by all""",
            [RADIUS**2, RADIUS**2],
        ).fetchall()
    seen = {(i, team): n for i, team, n in hits}
    groups: dict[tuple[str, str], list[tuple[str, int, int]]] = {}
    for side, agent, team, n, known in totals:
        groups.setdefault((side, agent), []).append((team, n, known))
    result = []
    for i, f in enumerate(found):
        rates = []
        for team, n, known in groups.get((f["side"], f["agent"]), []):
            total = known if f["kind"] == "Operator" else n
            if total >= TEAM_ROUNDS:
                rates.append(seen.get((i, team), 0) / total)
        result.append(sorted(rates))
    return result

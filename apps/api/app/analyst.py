"""Answers about one preparation. Every number comes from a counted record, never from a model.

A question only selects a topic and names. It is not executed, stored or sent off the machine.
"""

import re

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.agents import display, identity, registry
from app.analytics import library, revision
from app.grid import Row
from app.preparation import Scope, prepare, spoken
from app.tactics import scout

router = APIRouter(prefix="/api/v1")
HABITS = (
    "Recently supported tendency",
    "Supported tendency",
    "Preliminary observation",
    "Conflicting evidence",
)
# Concrete subjects win over words such as "recently" or "practice". The first match decides.
SUBJECTS = (
    (
        "situation",
        r"pistol|\beco\b|econom|weaker buy|retake|(post|after).{0,12}plant|overtime|full buy"
        r"|first (kill|blood|death|duel|player)|opening duel"
        r"|(win|won|record).*(operator|awp)|(operator|awp).*(win|won|record)",
    ),
    ("operator", r"operator|sniper|\bop\b|awp"),
    ("composition", r"\bcomp|agent pool|which agents|lineup"),
    ("site", r"which site|plant|bombsite|attack where"),
)
TOPICS = (
    ("similar", r"similar|looks? like|resembl"),
    ("exceptions", r"exception|contradict|didn.?t|absent|against this"),
    ("reliability", r"reliab|confiden|trust|how sure|sample size|accura"),
    ("change", r"chang|recent|lately|adapt|trend|still|outdated"),
    ("practice", r"practi|drill|counter|respon|prepare|what should|beat"),
    ("predictable", r"predictab|our habits|ourselves|read us"),
    (
        "habit",
        r"util|sentinel|trap|habit|pattern|setup|recon|smoke|flash|tendenc|where|often|\buses?\b|\bcasts?\b|\bplays?\b",
    ),
)
# One pattern per situation. Losing and facing forms come before their opposites.
SITUATION_WORDS = (
    ("Pistol rounds", r"pistol"),
    ("Retakes", r"retake"),
    ("Overtime", r"overtime"),
    ("Full buy against full buy", r"full buy"),
    ("Against a weaker buy", r"against.{0,12}(eco\b|weaker)|weaker opponent"),
    ("On a weaker buy", r"\beco\b|econom|weaker"),
    (
        "After losing the first player",
        r"(los|conced|give up|behind).{0,20}first|first death",
    ),
    ("After getting the first kill", r"first (kill|blood|duel|player)|opening duel"),
    ("After planting", r"plant"),
    ("With an Operator", r"operator|awp"),
)
# Some player names are ordinary words in a question.
COMMON = set(
    "the and how what when where which who why our their this that with from does use play "
    "map round rounds team player players site attack defense defend practice similar recent "
    "operator utility smoke flash recon setup habit pattern pistol eco retake first kill show "
    "find good best most often usually you they them can should change always angle still star spring "
    "fire mint shiny inner quest something wire none".split()
)
SIDES = {"attacker": "attack", "defender": "defense"}
CLASS_WORDS = {
    "setup": r"sentinel|trap|setup|placeable|trip|alarm|turret",
    "recon": r"recon|scan|dart|drone",
    "smoke": r"smoke|wall",
    "flash": r"flash|blind",
    "deny": r"molly|molotov|stall|damage|nade",
}


class Question(BaseModel):
    scope: Scope
    question: str = Field(min_length=1, max_length=500)
    own: bool = False


def proof(label: str, m: Row, refs: list[str] | None = None) -> Row:
    return dict(
        label=label,
        hits=m["hits"],
        total=m["total"],
        refs=m["refs"] if refs is None else refs,
        events=m.get("events", []),
    )


def percent(hits: int, total: int) -> str:
    return f"{100 * hits / total:.0f}%" if total else "no observations"


def grounded(answer: Row, names: set[str]) -> bool:
    """Reject text with a number that no attached count, rate or fixed definition explains."""
    allowed = set(answer["fixed"])
    for e in answer["evidence"]:
        if e["hits"] > e["total"] or len(set(e["refs"])) != len(e["refs"]):
            return False
        allowed |= {str(e["hits"]), str(e["total"])}
        if e["total"]:
            allowed.add(f"{100 * e['hits'] / e['total']:.0f}")
    text = " ".join(
        answer[k]
        for k in ("observation", "interpretation", "recommendation", "uncertainty")
    )
    for name in sorted(names, key=len, reverse=True):
        text = text.replace(name, "")
    return set(re.findall(r"\d+(?:\.\d+)?", text)) <= allowed


def nothing(observation: str, recommendation: str) -> Row:
    return dict(
        observation=observation,
        evidence=[],
        interpretation="",
        recommendation=recommendation,
        uncertainty="No statistic is shown because none was found for this question.",
        view="",
        finding=None,
        fixed=[],
    )


def describe(f: Row, who: str) -> Row:
    skill = re.split(" [·→] ", f["title"])
    label = (
        "the Operator at freeze end"
        if f["kind"] == "Operator"
        else "first kills"
        if f["kind"] == "Opening"
        else " then ".join(spoken(f["agent"], t) for t in f["title"].split(" → "))
        if f["kind"] == "Sequence"
        else spoken(f["agent"], skill[0])
    )
    where = f["location"].removeprefix("centered ")
    peer = f["peer"]
    # Only the earlier window is compared, matching the label.
    base = (
        f" Other teams average {100 * peer['rate']:.0f}%."
        if peer["rate"] is not None
        else " Too few other teams to compare."
    )
    fixed = re.findall(r"\d+", where)
    if peer["rate"] is not None:
        fixed.append(f"{100 * peer['rate']:.0f}")
    answer = f.get("answer")
    option = (
        f" {answer['name']} already uses {answer['skill']} on {SIDES[answer['side']]} here."
        if answer
        else ""
    )
    return dict(
        observation=f"{who} on {display(f['agent'])}, {f['side']} side: {label}"
        + (f", {where}" if where else "")
        + f", in {f['hits']}/{f['total']} rounds ({percent(f['hits'], f['total'])}).{base}",
        evidence=[
            proof("All rounds", f),
            proof("Earlier series", {**f["discovery"], "events": f["events"]}),
            proof("Recent series", {**f["validation"], "events": f["events"]}),
            *answered(f),
        ],
        interpretation=f["interpretation"],
        recommendation=response(f, option),
        uncertainty=f"{f['status']}. Recorded positions show where the player stood, not where utility landed.",
        view="match-preparation",
        finding=f["pattern_id"],
        # Fixed definitions only. 20 m is "near", and timing windows end at 20 and 60 seconds.
        fixed=[*fixed, "20", "60"],
    )


def answered(f: Row) -> list[Row]:
    t = f["tried"]
    if f["basis"] != "Past rounds do not favor this" or not t:
        return []
    return [
        dict(
            label=label,
            hits=won,
            total=n,
            refs=[],
            events=[],
        )
        for label, won, n in (
            ("Opponent won after answering nearby", t["won"], t["used"]),
            ("Opponent won with no such cast", t["rest_won"], t["rest"]),
        )
    ]


def response(f: Row, option: str) -> str:
    """Lead with the alternative when earlier opponents did worse with the direct answer."""
    if f["basis"] != "Past rounds do not favor this":
        return f"{f['action']}{option} {f['basis']}."
    t = f["tried"]
    return (
        f"{f['alternative']} Opponents with a suitable cast within 20 m won {t['won']}/{t['used']} rounds, "
        f"against {t['rest_won']}/{t['rest']} with no such cast recorded."
    )


def pick(findings: list[Row], q: str, people: dict[str, str]) -> tuple[list[Row], str]:
    """Narrow to what the question names. An empty result must not fall back to another habit."""
    pool = findings
    named = []
    player = [
        pid
        for pid, n in people.items()
        if n.lower() not in COMMON
        and re.search(rf"(?<!\w){re.escape(n.lower())}(?!\w)", q)
    ]
    if player:
        pool = [f for f in pool if f["player"] in player]
        named.append("that player")
    agents = [
        k
        for k, a in registry().items()
        if re.search(rf"(?<!\w){re.escape(a['name'].lower())}(?!\w)", q)
    ]
    if agents:
        wanted = {display(a) for a in agents}
        pool = [f for f in pool if display(f["agent"]) in wanted]
        named.append("that agent")
    for side, pattern in (("defender", "defen"), ("attacker", "attack")):
        if re.search(pattern, q):
            pool = [f for f in pool if f["side"] == side]
            named.append("that side")
    skills = {
        spoken(f["agent"], re.split(" [·→] ", f["title"])[0]).lower()
        for f in findings
        if f["kind"] not in ("Opening", "Operator")
    }
    asked = {s for s in skills if s in q}
    if asked:
        pool = [
            f
            for f in pool
            if spoken(f["agent"], re.split(" [·→] ", f["title"])[0]).lower() in asked
        ]
        named.append("that ability")
    else:
        kinds = [k for k, w in CLASS_WORDS.items() if re.search(w, q)]
        if kinds:
            pool = [f for f in pool if f["category"] in kinds]
            named.append("that kind of utility")
    return pool, " and ".join(named)


def topic(q: str) -> str:
    return next(
        (name for name, pattern in (*SUBJECTS, *TOPICS) if re.search(pattern, q)), ""
    )


def called(name: str, original: str) -> bool:
    """Whether a question names a player outside the report. Many names are ordinary words."""
    word = re.escape(name)
    if name.lower() != name or not name.isalpha():
        if re.search(rf"(?<!\w){word}(?!\w)", original):
            return True
    cue = r"(?:does|do|did|is|has|about|for|against|player)\s+"
    return bool(re.search(rf"{cue}{word}(?!\w)", original, re.IGNORECASE))


def reply(a: Question) -> Row:
    version = revision()
    q = a.question.lower()
    data = prepare(version, a.scope.model_dump_json())
    key = "ours" if a.own else "rival"
    subject = topic(q)
    teams = {k: n for g in library(version).games for k, n in g.teams.items()}
    mine, theirs = (teams.get(t, "").lower() for t in (a.scope.team, a.scope.opponent))
    if (
        subject == "predictable"
        or subject != "practice"
        and re.search(r"\b(our|we)\b", q)
        and not re.search(r"\b(they|their|them|opponents?)\b", q)
        or mine
        and mine in q
        and theirs not in q
    ):
        key = "ours"
    p = data[key]
    team = teams.get(p["team"], "This team")
    people = {x["id"]: x["name"] for x in p["players"]}
    outside = [
        n
        for k, n in teams.items()
        if k not in (a.scope.team, a.scope.opponent)
        and len(n) > 2
        and re.search(rf"(?<!\w){re.escape(n.lower())}(?!\w)", q)
        and not any(
            n.lower() in teams[k2].lower()
            for k2 in (a.scope.team, a.scope.opponent)
            if k2 in teams
        )
    ]
    names = {
        *people.values(),
        *teams.values(),
        *(a["name"] for a in registry().values()),
    }
    absent = {
        p.name
        for g in library(version).games
        for p in g.roster
        if p.pid not in people
        and len(p.name) > 2
        and p.name.lower() not in {n.lower() for n in people.values()}
        and p.name.lower() not in COMMON
        and identity(p.name) not in registry()
        and called(p.name, a.question)
    }
    if outside or absent:
        out = nothing(
            f"This report covers {teams.get(a.scope.team)} and {teams.get(a.scope.opponent)} only."
            if outside
            else f"{min(absent)} did not play for {team} in this sample.",
            "Change the opponent, then generate a new report.",
        )
    elif other := next(
        (
            m
            for m in {g.map for g in library(version).games}
            if m != a.scope.map and re.search(rf"\b{re.escape(m)}\b", q)
        ),
        "",
    ):
        out = nothing(
            f"This report covers {a.scope.map.title()} only, not {other.title()}.",
            "Change the map, then generate a new report.",
        )
    elif not p["rounds"]:
        out = nothing(
            "No rounds match these filters.", "Widen the dates or choose another map."
        )
    elif not subject:
        out = nothing(
            "That question is outside this report.",
            "Ask about a habit, the Operator, recent changes, exceptions, pistol rounds, retakes, plants or a drill.",
        )
    elif subject in ("operator", "situation", "composition", "site"):
        out = facts(
            subject,
            q,
            scout(version, a.scope.model_dump_json(), "operator")[key],
            team,
            p,
            people,
        )
    else:
        out = habits(subject, q, p, people, team)
        if key == "ours" and out["evidence"]:
            out["recommendation"] = (
                "Decide whether this is deliberate. If not, rehearse a second version."
            )
            out["evidence"] = out["evidence"][:3] + [
                e for e in out["evidence"][3:] if not e["label"].startswith("Opponent")
            ]
    names |= {f["answer"]["name"] for f in p["findings"] if f.get("answer")}
    if not grounded(out, names):
        out = nothing(
            "The answer did not match its evidence and was withheld.",
            "Open the report and inspect the rounds.",
        )
    out.pop("fixed")
    return dict(
        **out,
        topic=subject,
        team=team,
        scope=f"{len(p['series'])} series, {len(p['rounds'])} rounds",
        mode="Counted records only",
    )


def habits(subject: str, q: str, p: Row, people: dict[str, str], team: str) -> Row:
    pool, named = pick(p["findings"], q, people)
    order = {s: i for i, s in enumerate(HABITS)}
    if subject == "change":
        gone = [
            f
            for f in pool
            if f["status"] in ("Potentially outdated tendency", "Conflicting evidence")
        ]
        pool = sorted(
            gone, key=lambda f: f["validation"]["rate"] - f["discovery"]["rate"]
        ) or [f for f in pool if f["status"] in HABITS]
    elif not named:
        pool = [f for f in pool if f["status"] in HABITS]
        pool.sort(key=lambda f: order[f["status"]])
    if not pool:
        return nothing(
            f"No repeated pattern for {named or 'this selection'} clears the minimum in this sample.",
            "Widen the date range or lower the minimum rounds.",
        )
    f = pool[0]
    who = people.get(f["player"], "A player")
    out = describe(f, who)
    if subject == "exceptions":
        rest = f["total"] - f["hits"] - len(f["exceptions"])
        out["evidence"].append(
            dict(
                label="Rounds without it",
                hits=len(f["exceptions"]),
                total=f["total"],
                refs=f["exceptions"],
                events=[],
            )
        )
        out["interpretation"] = (
            f"The habit was absent in {len(f['exceptions'])}/{f['total']} rounds."
            + (
                f" {rest} more rounds have an unlocated cast and cannot be judged."
                if rest
                else ""
            )
        )
        out["fixed"].append(str(rest))
    elif subject in ("change", "reliability"):
        now, then = f["validation"], f["discovery"]
        out["interpretation"] = (
            f"Earlier series {then['hits']}/{then['total']}, recent series {now['hits']}/{now['total']}."
            if now["total"]
            else f"Earlier series {then['hits']}/{then['total']}. No recent series to check."
        )
    elif subject == "similar":
        out["recommendation"] = "Open a round below, then choose Find similar rounds."
        out["view"] = "similar"
    elif subject == "predictable":
        out["view"] = "self-scouting"
    return out


def facts(
    subject: str, q: str, t: Row, team: str, p: Row, people: dict[str, str]
) -> Row:
    """Team facts. A qualifier that cannot be applied is refused, never dropped."""
    asked = [
        pid
        for pid, n in people.items()
        if n.lower() not in COMMON
        and re.search(rf"(?<!\w){re.escape(n.lower())}(?!\w)", q)
    ]
    sided = [
        s for s, w in (("defender", "defen"), ("attacker", "attack")) if re.search(w, q)
    ]
    side = sided[0] if len(sided) == 1 else ""
    if re.search(r"chang|recent|lately|trend|outdated", q):
        return nothing(
            "This record is not split into earlier and recent series.",
            "Set the dates in Advanced filters, then compare two reports.",
        )
    if (
        asked
        and subject != "operator"
        or subject == "situation"
        and re.match(r"(who|which player)\b", q)
    ):
        return nothing(
            "This record is counted for the whole team, not for one player.",
            "Open the player profile, or ask about the player’s utility or Operator rounds.",
        )
    if subject in ("situation", "operator") and re.search(
        r"\b(site|retakes?|plant\w*|at|on|hold|take) [abc]\b|\b[abc] (site|retake)", q
    ):
        return nothing(
            "This record is not split by site.", "Filter the round list by hand."
        )
    if subject in ("composition", "site") and side == "defender":
        return nothing(
            "This record does not apply to defense alone.",
            "Ask about the whole team, or about defensive utility.",
        )
    if subject == "operator":
        o = t["operator"]
        if not o["holders"]:
            return nothing(
                f"{team} held no Operator at freeze end in this sample.",
                "Check the all-maps view.",
            )
        rounds_held = {
            x["player"]: next((s for s in x["sides"] if s["side"] == side), None)
            if side
            else x
            for x in o["holders"]
            if not asked or x["player"] in asked
        }
        held = [
            x for x in o["holders"] if (r := rounds_held.get(x["player"])) and r["hits"]
        ]
        phrase = f" on {SIDES[side]}" if side else ""
        if not held:
            who = people[asked[0]] if asked else team
            return nothing(
                f"{who} held no Operator at freeze end{phrase} on this map in this sample.",
                "Check the all-maps view.",
            )
        h = max(held, key=lambda x: (rounds_held[x["player"]] or x)["hits"])
        sides = {s["side"]: s for s in h["sides"]}
        if side:
            s = sides[side]
            return dict(
                observation=f"{h['name']} held the Operator{phrase} in {s['hits']}/{s['total']} rounds on this map.",
                evidence=[proof(f"Held{phrase}", s)],
                interpretation=""
                if asked
                else f"No {team} player held it more often{phrase}.",
                recommendation="Use the Operator panel to see where this player was first recorded in each part of the round.",
                uncertainty="Inventory at freeze end. The feed does not record purchases or weapon transfers.",
                view="operator-setup",
                finding=None,
                fixed=[],
            )
        return dict(
            observation=f"{h['name']} held the Operator in {h['hits']}/{h['total']} rounds on this map."
            + ("" if asked else f" No {team} player held it more often."),
            evidence=[
                proof("Rounds held", h),
                *(
                    proof("On defense" if k == "defender" else "On attack", s)
                    for k, s in sides.items()
                ),
                proof("First duels won while holding it", h["duels"]),
            ],
            interpretation=f"Won {h['duels']['hits']}/{h['duels']['total']} first duels while holding it."
            if h["duels"]["total"]
            else "No first duel recorded while holding it.",
            recommendation="Use the Operator panel to see where this player was first recorded in each part of the round.",
            uncertainty="Inventory at freeze end. The feed does not record purchases or weapon transfers.",
            view="operator-setup",
            finding=None,
            fixed=[],
        )
    if subject == "situation":
        name = next(k for k, w in SITUATION_WORDS if re.search(w, q))
        by = {x["name"]: x for x in t["situations"]}
        m = by[name]
        if re.search(r"how often", q) and "first" in name.lower():
            total = (
                by["After getting the first kill"]["total"]
                + by["After losing the first player"]["total"]
            )
            verb = "lost the first player" if "losing" in name else "got the first kill"
            if side or not total:
                return nothing(
                    "First kills are not counted for that selection.",
                    "Set the side in Advanced filters.",
                )
            return dict(
                observation=f"{team} {verb} in {m['total']}/{total} rounds with a first kill.",
                evidence=[
                    dict(
                        label=verb.capitalize(),
                        hits=m["total"],
                        total=total,
                        refs=m["eligible"],
                        events=[],
                    )
                ],
                interpretation=m["formula"],
                recommendation="Watch who took the fight and who could trade.",
                uncertainty="Opponent strength is not adjusted.",
                view="situations",
                finding=None,
                fixed=[],
            )
        if side:
            eligible = [r for r in m["eligible"] if p["rounds"][r]["side"] == side]
            refs = [r for r in m["refs"] if p["rounds"][r]["side"] == side]
            m = {
                **m,
                "hits": len(refs),
                "total": len(eligible),
                "refs": refs,
                "peer": None,
            }
            name = f"{name} on {SIDES[side]}"
        if not m["total"]:
            return nothing(
                f"No rounds for “{name}” in this sample.", "Widen the date range."
            )
        peer = None if m["peer"] is None else f"{100 * m['peer']:.0f}"
        return dict(
            observation=f"{team} won {m['hits']}/{m['total']} ({percent(m['hits'], m['total'])}). {name}."
            + (f" Other teams average {peer}% on this map." if peer else ""),
            evidence=[proof(name + " won", m)],
            interpretation=m["formula"],
            recommendation="Watch the lost rounds before changing a plan.",
            uncertainty="Fewer than 30 rounds is a small sample."
            if m["total"] < 30
            else "Opponent strength is not adjusted.",
            view="situations",
            finding=None,
            fixed=[
                *([peer] if peer else []),
                "30",
                *re.findall(r"\d+", m["formula"].replace(",", "")),
            ]
            + re.findall(r"\d+", m["formula"]),
        )
    if subject == "site":
        s = t["sites"]
        if not s["sites"]:
            return nothing(
                "No plants recorded in this sample.", "Widen the date range."
            )
        best = max(s["sites"], key=lambda x: len(x["refs"]))
        return dict(
            observation=f"{team} planted at {best['site']} in {len(best['refs'])}/{s['planted']} planted attack rounds.",
            evidence=[
                dict(
                    label=f"Plants at {x['site']}",
                    hits=len(x["refs"]),
                    total=s["planted"],
                    refs=x["refs"],
                    events=[],
                )
                for x in s["sites"]
            ],
            interpretation="Counts where the spike went down, not every site they attacked.",
            recommendation="Compare the timing of each site before choosing a stack.",
            uncertainty="Attacks stopped before a plant are not included.",
            view="situations",
            finding=None,
            fixed=[],
        )
    comps = t["compositions"]
    if not comps:
        return nothing("No complete lineup in this sample.", "Widen the date range.")
    c = comps[0]
    total = sum(x["maps"] for x in comps)
    return dict(
        observation=f"{team} ran {', '.join(c['agents'])} on {c['maps']}/{total} maps and won {c['wins']}.",
        evidence=[
            dict(
                label="Maps with this lineup",
                hits=c["maps"],
                total=total,
                refs=[],
                events=[],
            ),
            dict(
                label="Map wins with it",
                hits=c["wins"],
                total=c["maps"],
                refs=[],
                events=[],
            ),
        ],
        interpretation="A lineup’s record also reflects the opponents it faced.",
        recommendation="Prepare for the most recent lineup first.",
        uncertainty=f"Last seen {c['last']}.",
        view="compositions",
        finding=None,
        fixed=re.findall(r"\d+", c["last"]),
    )


@router.post("/preparation/ask")
def answer(question: Question) -> Row:
    return reply(question)

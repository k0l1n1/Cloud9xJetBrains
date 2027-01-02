from datetime import date
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

type ID = Annotated[str, Field(min_length=1, max_length=100)]


class Filters(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    team: ID
    opponent: ID | None = None
    tournament: ID | None = None
    map: ID | None = None
    patch: ID | None = None
    agent: ID | None = None
    player: ID | None = None
    ability: ID | None = None
    side: Literal["attacker", "defender"] | None = None
    phase: Literal["buy", "early", "mid", "late"] | None = None
    since: date | None = None
    until: date | None = None
    weapon: Literal["operator", "odin"] = "operator"
    start: int | None = Field(None, ge=-300, le=3600)
    stop: int | None = Field(None, ge=-300, le=3600)
    radius: int = Field(400, ge=100, le=1200)
    trade: int = Field(5, ge=1, le=15)
    number: int | None = Field(None, ge=1, le=200)

    @model_validator(mode="after")
    def ranges(self) -> Self:
        if (self.since and self.until and self.since > self.until) or (
            self.start is not None and self.stop is not None and self.start >= self.stop
        ):
            raise ValueError("Invalid interval")
        return self


class Player(BaseModel):
    pid: str
    team: str
    name: str
    agent: str


class Snapshot(Player):
    side: str
    items: list[str] | None
    money: int | None
    value: int | None
    x: float | None
    y: float | None


class Game(BaseModel):
    series_winner: str | None = None
    gid: str
    sid: str
    teams: dict[str, str]
    scores: dict[str, int]
    map: str
    patch: str
    date: str
    tournament: str
    winner: str
    bounds: dict[str, dict[str, float]]
    roster: list[Player]


class Coverage(BaseModel):
    series: int
    games: int
    excluded: int
    rounds: int
    events: int
    inventory_missing: int
    quality: dict[str, int]
    types: dict[str, int]


class Catalog(BaseModel):
    games: list[Game]
    coverage: Coverage


class Event(BaseModel):
    rid: str
    eid: str
    sec: float
    kind: str
    actor: str
    target: str
    team: str | None
    weapon: str | None
    x: float | None
    y: float | None
    tx: float | None
    ty: float | None
    dx: float | None
    dy: float | None
    quality: str | None


class Round(BaseModel):
    rid: str
    gid: str
    n: int
    side: str
    win: bool
    opening: bool | None
    owners: list[str] | None
    casts: int
    kills: int
    economy: int | None


class Replay(BaseModel):
    rid: str
    game: Game
    players: list[Snapshot]
    events: list[Event]
    score: dict[str, int]


class Metric(BaseModel):
    label: str
    hits: int
    total: int
    refs: list[str]
    definition: str


class Pattern(BaseModel):
    label: str
    hits: int
    total: int
    games: int
    series: int
    refs: list[str]
    advice: str
    player: str
    skill: str
    event_ids: list[str]
    later: str | None
    x: float | None = None
    y: float | None = None


class Chain(BaseModel):
    area: str
    side: str
    lead: str
    follow: str
    lead_agent: str
    follow_agent: str
    delay: float
    refs: list[str]
    pool: int
    series: int


class WeaponWindow(BaseModel):
    area: str
    side: str
    player: str
    agent: str
    band: str
    refs: list[str]
    kills: int
    openings: int
    located: int
    region: str
    region_refs: list[str]


class Analysis(BaseModel):
    lead_rounds: list[list[str]] = Field(default_factory=list)
    chains: list[Chain] = Field(default_factory=list)
    windows: list[WeaponWindow] = Field(default_factory=list)
    series_metric: Metric
    agent_metrics: list[Metric]
    rounds: list[Round]
    metrics: list[Metric]
    weapon_metrics: list[Metric]
    patterns: list[Pattern]
    points: list[Event]
    abilities: list[str]
    weapons: dict[str, int]
    timings: dict[str, int]
    matched: int
    cast_count: int
    clipped: bool
    summary: list[str]


class Ask(BaseModel):
    filters: Filters
    question: str = Field(min_length=1, max_length=500)


class Answer(BaseModel):
    measures: list[Metric] = Field(default_factory=list)
    next_action: str = ""
    limitations: str = ""
    text: str
    refs: list[str]
    mode: str
    filters: Filters


class Draft(BaseModel):
    title: ID
    filters: Filters
    notes: str = Field("", max_length=5000)


class Report(Draft):
    id: str
    created: str
    lines: list[str]
    refs: list[str]


class Note(BaseModel):
    text: str = Field("", max_length=5000)
    bookmarked: bool = False

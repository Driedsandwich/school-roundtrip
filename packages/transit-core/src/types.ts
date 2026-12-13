/** 読み込んだ GTFS の型と、関数の入力・出す物の型。出す物はすべて JSON にそのまま出せる形（Map・Date・undefined を含まない）。 */

export interface Stop {
  stop_id: string;
  stop_name: string;
  stop_lat: number | null;
  stop_lon: number | null;
  location_type: number;
  parent_station: string | null;
}

export interface Route {
  route_id: string;
  agency_id: string | null;
  route_short_name: string;
  route_long_name: string;
  route_type: number;
}

export interface Trip {
  trip_id: string;
  route_id: string;
  service_id: string;
  trip_headsign: string;
  direction_id: number | null;
}

export interface StopTime {
  trip_id: string;
  stop_id: string;
  stop_sequence: number;
  /** 運行日の 0 時からの秒。空欄は null。 */
  arrival_sec: number | null;
  departure_sec: number | null;
  /** 0=乗れる 1=乗れない 2=電話 3=運転士に頼む（空欄は 0） */
  pickup_type: number;
  drop_off_type: number;
}

export interface CalendarRow {
  service_id: string;
  monday: boolean;
  tuesday: boolean;
  wednesday: boolean;
  thursday: boolean;
  friday: boolean;
  saturday: boolean;
  sunday: boolean;
  start_date: string; // YYYYMMDD
  end_date: string; // YYYYMMDD
}

export interface CalendarDate {
  service_id: string;
  date: string; // YYYYMMDD
  /** 1=その日だけ足す 2=その日だけ抜く */
  exception_type: 1 | 2;
}

export interface FeedInfo {
  feed_publisher_name: string;
  feed_lang: string;
  feed_start_date: string | null;
  feed_end_date: string | null;
  feed_version: string | null;
}

/** 停留所ごとの索引の 1 件: その停留所を通る便と、便の中の位置。 */
export interface StopVisit {
  trip_id: string;
  /** stopTimesByTrip.get(trip_id) の中の添え字 */
  index: number;
}

export interface Feed {
  stops: Map<string, Stop>;
  routes: Map<string, Route>;
  trips: Map<string, Trip>;
  /** 便ごとの stop_times（stop_sequence の昇順） */
  stopTimesByTrip: Map<string, StopTime[]>;
  /** 停留所ごとの索引（乗り換えを後から足すときの足場） */
  visitsByStop: Map<string, StopVisit[]>;
  calendar: Map<string, CalendarRow>;
  calendarDates: CalendarDate[];
  feedInfo: FeedInfo | null;
  counts: { stops: number; routes: number; trips: number; stop_times: number; calendar: number; calendar_dates: number };
  warnings: string[];
}

export type ServiceDayStatus = "ok" | "no_service" | "out_of_feed_period";

export interface ServicesOnResult {
  date: string; // YYYY-MM-DD
  weekday: string;
  status: ServiceDayStatus;
  in_feed_period: boolean;
  feed_period: { start: string | null; end: string | null };
  service_ids: string[];
  /** 何で決まったか（service_id ごと） */
  basis: { service_id: string; by: "calendar" | "calendar_dates_added" }[];
  removed_by_calendar_dates: string[];
  evidence: { feed_version: string | null };
}

export interface StopCandidate {
  stop_id: string;
  /** 停留所まで（から）歩く分数。既定 0。 */
  walk_min?: number;
}

export type DirectMode = "arrive_by" | "depart_after";
export type BoardingOrder = "earliest_boarding" | "latest_boarding";

export interface DirectQuery {
  date: string;
  from: StopCandidate[];
  to: StopCandidate[];
  /** "arrive_by"=この時刻までに着く / "depart_after"=この時刻より後に出る（どちらも、ちょうどの時刻を含む） */
  mode: DirectMode;
  /** "HH:MM"・"HH:MM:SS"（24 時超えも可）か、0 時からの秒 */
  time: string | number;
  /** depart_after のとき、到着順に代えて乗車時刻順で選ぶ。 */
  boarding_order?: BoardingOrder;
  /** 出す便の数の上限（既定は無制限） */
  limit?: number;
}

export type NoResultReason =
  | "out_of_feed_period"
  | "no_service_on_date"
  | "no_trip_serves_stops"
  | "no_trip_matches_time";

export interface TimePoint {
  time: string; // HH:MM:SS（24 時超えもそのまま）
  sec: number;
}

export interface StopAtTime extends TimePoint {
  stop_id: string;
  stop_name: string;
  stop_sequence: number;
}

export interface DirectTripResult {
  trip_id: string;
  service_id: string;
  route: { route_id: string; route_short_name: string; route_long_name: string };
  trip_headsign: string;
  board: StopAtTime;
  alight: StopAtTime;
  walk_from_min: number;
  walk_to_min: number;
  /** 歩きを含めた出発（乗る停留所へ歩き出す時刻） */
  leave_at: TimePoint;
  /** 歩きを含めた到着（降りる停留所から歩き着く時刻） */
  arrive_at: TimePoint;
  ride_min: number;
  total_min: number;
  /** depart_after のとき: 条件の時刻から歩き出すまでの待ち（分）。arrive_by では null */
  wait_min: number | null;
  /** arrive_by のとき: 着いてから条件の時刻までの余裕（分）。depart_after では null */
  slack_min: number | null;
}

export interface DirectTripsResult {
  query: {
    date: string; // YYYY-MM-DD
    mode: DirectMode;
    time: TimePoint;
    from: { stop_id: string; walk_min: number }[];
    to: { stop_id: string; walk_min: number }[];
    limit: number | null;
    boarding_order?: BoardingOrder;
  };
  found: boolean;
  reason: NoResultReason | null;
  trips: DirectTripResult[];
  evidence: {
    feed_version: string | null;
    date: string;
    service_day_status: ServiceDayStatus;
    service_ids_active: string[];
    trip_ids: string[];
    stop_ids: string[];
    service_ids_used: string[];
    unknown_stop_ids: string[];
  };
}

export interface RoundTripQuery {
  date: string;
  /** 家の側の候補の停留所（行きで乗る・帰りで降りる） */
  home: StopCandidate[];
  /** 学校の側の候補の停留所（行きで降りる・帰りで乗る） */
  school: StopCandidate[];
  /** 始業の時刻（この時刻までに着く） */
  arrive_by: string | number;
  /** 部活の終わりの時刻（この時刻より後に出る） */
  depart_after: string | number;
  limit?: number;
}

export type RoundTripStatus = "both" | "outbound_only" | "return_only" | "none";

export interface RoundTripResult {
  date: string;
  status: RoundTripStatus;
  status_ja: "行きも帰りも成立" | "行きだけ" | "帰りだけ" | "どちらも無い";
  outbound: DirectTripsResult;
  return: DirectTripsResult;
  evidence: {
    feed_version: string | null;
    trip_ids: string[];
    stop_ids: string[];
    service_ids_used: string[];
  };
}

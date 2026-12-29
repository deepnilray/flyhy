// Editable state-machine reconstruction from the verified V48 Flyhy bundle.
// Story content and flight acceptance rules are preserved; no DOM, renderer or storage globals.
export function createCampaignEngine(world) {
  const {
    terrainHeight,
    safeBeacon,
    beacons: BEACONS,
    physicalMetres,
    sourceUnits,
    inAirfield,
    onRunway,
    surfaceElevation,
    nearestAirfield,
    aircraftProfiles: AIRCRAFT_PROFILES,
    helle: HELLE,
    leknes: LEKNES,
  } = world;
  const MAP_SCALE = 1,
    LEGACY_MAP_SCALE = 0.6,
    TITLE = "Aster Coast: The Last Light";
  const recordedScale = (value) =>
    value === MAP_SCALE || value === LEGACY_MAP_SCALE ? value : null;
  for (const fn of [
    terrainHeight,
    safeBeacon,
    physicalMetres,
    sourceUnits,
    inAirfield,
    onRunway,
    surfaceElevation,
    nearestAirfield,
  ])
    if (typeof fn !== "function") throw new TypeError("Incomplete campaign world adapter");
  var CHARACTERS = Object.freeze({
      ingrid: Object.freeze({
        name: "Ingrid",
        role: "Charter operations manager",
        description:
          "Keeps the load sheet, calls the ground team and will never trade safety for a promise.",
      }),
      marta: Object.freeze({
        name: "Marta",
        role: "Skrova postkeeper",
        description:
          "Knows every family on the island and keeps an old lantern above the sorting desk.",
      }),
      eirik: Object.freeze({
        name: "Eirik",
        role: "Airport rescue and firefighting crew member",
        description:
          "A quiet, practical professional at Helle. Trust comes from good judgment, not spectacle.",
      }),
      asta: Object.freeze({
        name: "Asta",
        role: "Community nurse",
        description:
          "Coordinates sealed supplies with the clinic. Medical care remains with qualified staff.",
      }),
      liv: Object.freeze({
        name: "Liv",
        role: "Schoolteacher",
        description: "Wants her pupils to see a future for themselves on the islands.",
      }),
      signe: Object.freeze({
        name: "Signe",
        role: "Fishing cooperative coordinator",
        description:
          "Trying to keep a difficult winter season from costing the island its livelihoods.",
      }),
      anders: Object.freeze({
        name: "Anders",
        role: "Harbour mechanic",
        description: "Can mend nearly anything, if the right parts reach his workbench.",
      }),
    }),
    AIRFIELDS = { airport: HELLE, leknes: LEKNES },
    ICAO = { airport: "ENSH", leknes: "ENLK" },
    SUPPORTED_AIRCRAFT = Object.freeze(["prop", "jet"]),
    isGroundPhase = (e) => ["parked", "taxi", "takeoff", "landed"].includes(e),
    finiteOr = (e, t = 0) => (Number.isFinite(e) ? e : t),
    boundedCount = (e, t = 1e4) => Math.max(0, Math.min(t, Math.floor(finiteOr(e)))),
    legDefinition = (e, t, a, r, o, i, s = [], u = !1, n = {}) =>
      Object.freeze({
        from: e,
        to: t,
        cargo: a,
        aircraft: r,
        weather: o,
        light: i,
        beacons: Object.freeze(s),
        required: u,
        narrative: Object.freeze(n),
      }),
    dayDefinition = (e, t, a, r, o, i) =>
      Object.freeze({
        id: e,
        title: t,
        note: a,
        story: r,
        arrival: o,
        legs: Object.freeze(i),
      }),
    DAYS = Object.freeze([
      dayDefinition(
        "letters",
        "A letter with no stamp",
        "Ingrid \xB7 operations manager",
        "Trygve Solheim is home after years away. Marta has bundled the post twice: once against the sea, once against you. She slips a letter for Anders under the string. At Helle, Ingrid checks the manifest and leaves tomorrow\u2019s line blank.",
        "Marta calls from the quay. Anders got his letter. Ingrid puts your name in pencil on tomorrow\u2019s roster.",
        [
          legDefinition(
            "airport",
            "leknes",
            "Island post and small parcels",
            "prop",
            "maritime",
            "golden",
            [2],
            !1,
            {
              dispatcher: "Ingrid",
              dispatch:
                "\u201CEight parcels. One letter. One aircraft. I expect all three back in the records.\u201D",
              decision:
                "Direct to Leknes, or log the optional Kabelv\xE5g checkpoint if visibility allows. Both count.",
              via: "Kabelv\xE5g is in the log. Marta wants to know if the church still looks as large from above.",
              direct:
                "A straight line in the log. Marta says Kabelv\xE5g will probably be there tomorrow.",
            },
          ),
        ],
      ),
      dayDefinition(
        "cooler",
        "Keep the blue side up",
        "Asta \xB7 community nurse",
        "Asta has sent a blue cooler to Leknes with a strip of yellow tape across the lid. Routine clinic supplies. The clouds have settled on the hills, and Eirik is waiting at Helle. The tape reads: BLUE SIDE UP, PLEASE.",
        "The yellow tape is unbroken. Eirik sends the cooler onward and offers you the coffee he promised. Over the radio Ingrid uses your name, not your call sign.",
        [
          legDefinition(
            "leknes",
            "airport",
            "Sealed routine clinic supplies",
            "prop",
            "overcast",
            "day",
            [4],
            !1,
            {
              dispatcher: "Eirik",
              dispatch:
                "\u201CI\u2019ve got a kettle and a dry apron jacket. Neither is going anywhere.\u201D",
              decision:
                "Keep the direct route if visibility is poor; \xD8rsv\xE5gv\xE6r is an optional checkpoint, never a requirement.",
              via: "\xD8rsv\xE5gv\xE6r logged. Eirik has poured two cups, not timed the arrival.",
              direct: "Straight to Helle. Eirik has already poured your coffee.",
            },
          ),
        ],
      ),
      dayDefinition(
        "classroom",
        "A map drawn in blue",
        "Liv \xB7 schoolteacher",
        "Liv\u2019s two pupils have drawn the islands as a chain of sausages. One asks whether Henningsv\xE6r really looks like a hook. The lesson is in Leknes; the route is your decision.",
        "Liv folds a drawing into your hand: blue water, yellow wings, a plane much too large for its islands. There is a tiny figure in the cockpit. You tuck it into the flight notes.",
        [
          legDefinition(
            "airport",
            "leknes",
            "School visit passengers",
            "jet",
            "maritime",
            "day",
            [3],
            !1,
            {
              dispatcher: "Liv",
              dispatch:
                "\u201COne has brought a ruler. The other has brought twelve questions. You can answer the easy ones.\u201D",
              decision:
                "Fly directly or log Henningsv\xE6r if conditions permit a safe view. The school visit comes first.",
              via: "The pupils draw a hook where Henningsv\xE6r belongs. They still get the scale spectacularly wrong.",
              direct: "No Henningsv\xE6r on the route. The drawing has yellow wings anyway.",
            },
          ),
        ],
      ),
      dayDefinition(
        "catch",
        "When the pump stops",
        "Signe \xB7 fishing cooperative",
        "Snow starts while Signe is counting the day\u2019s fishery samples. Anders calls: the harbour pump has stopped. Two different problems, one aircraft, and only one set of cargo ready.",
        "Signe checks the sealed samples one by one. Then she shows you the part number Anders wrote on the back of a receipt. If someone finds it in Leknes, could you carry it home?",
        [
          legDefinition(
            "leknes",
            "airport",
            "Sealed fishery samples and paperwork",
            "prop",
            "snow",
            "day",
            [2],
            !1,
            {
              dispatcher: "Ingrid",
              dispatch:
                "\u201CSnow. Forget the clock. Signe can count samples; I can count landings.\u201D",
              decision:
                "Take the simpler route in snow, or count the optional Kabelv\xE5g waypoint only if it remains sensible.",
              via: "Kabelv\xE5g recorded. Signe has ticked the last sample off her list.",
              direct:
                "No checkpoint. Every sample has a tick beside it. That is Signe\u2019s entire drawing of the day.",
            },
          ),
        ],
      ),
      dayDefinition(
        "ferry",
        "The kettle is still on",
        "Eirik \xB7 airport rescue crew",
        "Rain has displaced the ferry timetable. The island crew have already brought passengers and essentials to Helle. A man keeps looking at his watch. Ingrid has arranged the westbound charter; Eirik is on duty.",
        "At Leknes the passenger finally stops checking his watch. Eirik hears your arrival report at Helle and says the kettle is still on.",
        [
          legDefinition(
            "airport",
            "leknes",
            "Transfer passengers and essentials",
            "prop",
            "rain",
            "day",
            [4],
            !1,
            {
              dispatcher: "Eirik",
              dispatch:
                "\u201CI\u2019ve seen that look. It\u2019s a watch, not a weather forecast.\u201D",
              decision:
                "Use the direct route if conditions warrant. \xD8rsv\xE5gv\xE6r is optional; the only obligation is a safe delivery.",
              via: "\xD8rsv\xE5gv\xE6r logged. The passenger\u2019s watch has disappeared into his coat.",
              direct: "Leknes, direct. The passenger puts his watch in his pocket.",
            },
          ),
        ],
      ),
      dayDefinition(
        "repair",
        "Part number 47",
        "Anders \xB7 harbour mechanic",
        "Anders has found the matching pump component in Leknes. Its box is smaller than the trouble it has caused. Marta adds a replacement bulb for the harbour hall. The rain has eased; the evening may yet clear.",
        "Later, Anders sends a message containing only three words: It turns again. Marta says the hall has a new bulb. Ingrid asks whether you remember what a day off is.",
        [
          legDefinition(
            "leknes",
            "airport",
            "Pump spares, workshop fittings and a lamp",
            "prop",
            "overcast",
            "golden",
            [2],
            !1,
            {
              dispatcher: "Anders",
              dispatch:
                "\u201CCheck the label. Forty-seven. Not forty-seven B. I\u2019m not taking it apart twice.\u201D",
              decision:
                "The showers have eased; Kabelv\xE5g is an optional check-in on the way home. Staying direct is equally valid.",
              via: "Kabelv\xE5g logged. Marta says a break in the clouds lit the ferry.",
              direct: "Direct return. Part number forty-seven is where Anders needs it.",
            },
          ),
        ],
      ),
      dayDefinition(
        "harbour",
        "The light at the quay",
        "The Skrova community",
        "Fly the authorized medical transfer to Leknes, then return supplies and a support team to Helle.",
        "The last ferry ties up at Skrova. The pump hums. In the hall, someone has pinned a yellow-winged aeroplane beside the post list. Ingrid sends a photograph of next week\u2019s roster. This time your name is in ink.",
        [
          legDefinition(
            "airport",
            "leknes",
            "Authorized medical transfer to Leknes",
            "prop",
            "maritime",
            "day",
            [3],
            !1,
            {
              dispatcher: "Ingrid",
              story:
                "The sea transfer from Skrova is complete. The medical team has cleared the onward flight from Helle to Leknes.",
              arrival:
                "Medical staff received the patients for onward care at Gravdal. Replacement supplies and a support team are ready.",
              dispatch:
                "\u201CThe medical team is in charge of the patients.\u201D",
              decision: "Henningsv\xE6r is optional; the transfer takes priority.",
              via: "Henningsv\xE6r logged. The team confirmed the transfer.",
              direct: "Direct to Leknes. The medical team confirmed the transfer.",
            },
          ),
          legDefinition(
            "leknes",
            "airport",
            "Replacement supplies and support team",
            "jet",
            "clear",
            "golden",
            [1],
            !1,
            {
              dispatcher: "Elias",
              story:
                "The patients are in the care of medical staff. Return the support team and replacement supplies to Helle.",
              dispatch:
                "\u201CWhatever happens, we report exactly what happened.\u201D",
              decision:
                "Log Svolv\xE6r if conditions allow, or fly directly home to Helle. There is no reward for risking the arrival.",
              via: "Svolv\xE6r goes into the logbook beside your eighth receipt.",
              direct:
                "No final checkpoint. Eight receipts, eight signatures. Close the logbook.",
            },
          ),
        ],
      ),
    ]),
    LEGS = DAYS.flatMap((e, t) =>
      e.legs.map((a, r) =>
        Object.freeze({
          day: t + 1,
          leg: r,
          dayData: e,
          legData: a,
          id: e.id + "-" + (r + 1),
        }),
      ),
    ),
    STATUSES = ["ready", "active", "failed", "leg-complete", "day-complete", "finished"],
    routeDistance = (e, t) =>
      physicalMetres(
        Math.hypot(AIRFIELDS[e].x - AIRFIELDS[t].x, AIRFIELDS[e].z - AIRFIELDS[t].z),
      ),
    findMissionLeg = (e, t) => LEGS.find((a) => a.day === e && a.leg === t),
    completionStatus = (e) =>
      e.day === DAYS.length && e.leg === e.dayData.legs.length - 1
        ? "finished"
        : e.leg < e.dayData.legs.length - 1
          ? "leg-complete"
          : "day-complete",
    airportSummary = (e) => ({
      id: e,
      icao: ICAO[e],
      name: AIRFIELDS[e].name + " (" + ICAO[e] + ")",
      x: AIRFIELDS[e].x,
      z: AIRFIELDS[e].z,
    });
  function makeWaypoint(e, t = !1) {
    let a = safeBeacon(BEACONS[e]);
    return Object.freeze({
      id: "beacon-" + e,
      index: e,
      name: a.name,
      x: a.x,
      z: a.z,
      y: Math.max(a.y, terrainHeight(a.x, a.z) + sourceUnits(220)),
      radius: 1500,
      vertical: 650,
      minClearance: 125,
      required: t,
    });
  }
  function newCampaign() {
    return {
      version: 1,
      day: 1,
      leg: 0,
      status: "ready",
      attempts: 0,
      attemptsThisLeg: 0,
      retries: 0,
      completed: [],
      pendingArrival: null,
      attempt: null,
      reason: "",
      resumeNotice: "",
    };
  }
  function resetCampaign() {
    return newCampaign();
  }
  function validateCompletedRecord(e, t, legacy = false) {
    if (
      !e ||
      e.id !== t.id ||
      e.day !== t.day ||
      e.leg !== t.leg ||
      e.from !== t.legData.from ||
      e.to !== t.legData.to ||
      !SUPPORTED_AIRCRAFT.includes(e.aircraft)
    )
      return null;
    let scale =
      e.mapScale === undefined && legacy ? LEGACY_MAP_SCALE : recordedScale(e.mapScale);
    if (scale === null) return null;
    let a = (routeDistance(e.from, e.to) * scale) / MAP_SCALE,
      r = finiteOr(e.time, -1),
      o = finiteOr(e.distance, -1),
      i = finiteOr(e.airborneTime, -1),
      s = finiteOr(e.sinkRate, -1);
    if (
      r < (a / AIRCRAFT_PROFILES[e.aircraft].max) * 0.82 ||
      r > 86400 ||
      i < (a / AIRCRAFT_PROFILES[e.aircraft].max) * 0.73 ||
      i > r + 0.5 ||
      o < a * 0.88 ||
      o > 1e7 ||
      s < 0 ||
      s > 7.6
    )
      return null;
    let u = (Array.isArray(e.optionalWaypoints) ? e.optionalWaypoints : []).filter((n) =>
      t.legData.beacons.includes(n),
    );
    return {
      id: t.id,
      day: t.day,
      leg: t.leg,
      from: e.from,
      to: e.to,
      aircraft: e.aircraft,
      time: Math.round(r * 100) / 100,
      distance: Math.round(o * 10) / 10,
      airborneTime: Math.round(i * 100) / 100,
      sinkRate: Math.round(s * 100) / 100,
      mapScale: scale,
      optionalWaypoints: [...new Set(u)],
    };
  }
  function deserializeCampaign(e, legacy = false) {
    let t;
    try {
      t = typeof e == "string" ? JSON.parse(e) : e;
    } catch {}
    let a = newCampaign();
    if (!t || typeof t != "object" || t.version !== 1) return a;
    let r = Array.isArray(t.completed) ? t.completed : [];
    for (let u = 0; u < Math.min(r.length, LEGS.length); u++) {
      let n = validateCompletedRecord(r[u], LEGS[u], legacy);
      if (!n) break;
      a.completed.push(n);
    }
    ((a.attempts = Math.max(a.completed.length, boundedCount(t.attempts))),
      (a.retries = boundedCount(t.retries)),
      (a.attemptsThisLeg = boundedCount(t.attemptsThisLeg)));
    let o = a.completed.length;
    // Only a validated receipt for the current, completed leg can reopen its
    // handover. Saves predating the marker keep their existing next action.
    const last = LEGS[o - 1];
    if (last && t.pendingArrival === last.id && t.day === last.day &&
        t.leg === last.leg && t.status === completionStatus(last)) a.pendingArrival = last.id;
    if (o === LEGS.length) {
      let u = LEGS.at(-1);
      return ((a.day = u.day), (a.leg = u.leg), (a.status = "finished"), a);
    }
    let i = o ? LEGS[o - 1] : null,
      s = LEGS[o];
    return i && t.day === i.day && t.leg === i.leg && t.status === completionStatus(i)
      ? ((a.day = i.day), (a.leg = i.leg), (a.status = completionStatus(i)), a)
      : ((a.day = s.day),
        (a.leg = s.leg),
        (a.status = "ready"),
        (t.day !== s.day || t.leg !== s.leg) && (a.attemptsThisLeg = 0),
        t.status === "active"
          ? (a.resumeNotice =
              "Previous sortie was not completed. Start this leg again; earlier deliveries remain saved.")
          : t.status === "failed" &&
            ((a.status = "failed"),
            (a.reason =
              typeof t.reason == "string"
                ? t.reason.slice(0, 180)
                : "Sortie interrupted. Retry the same leg.")),
        a);
  }
  function serializeCampaign(e) {
    return JSON.stringify({
      version: 1,
      day: e.day,
      leg: e.leg,
      status: STATUSES.includes(e.status) ? e.status : "ready",
      attempts: boundedCount(e.attempts),
      attemptsThisLeg: boundedCount(e.attemptsThisLeg),
      retries: boundedCount(e.retries),
      completed: e.completed || [],
      pendingArrival: e.pendingArrival || null,
      reason: String(e.reason || "").slice(0, 180),
    });
  }
  function currentMission(e) {
    let t = findMissionLeg(e?.day, e?.leg);
    if (!t) return null;
    let a = t.legData,
      r = t.dayData,
      o = a.narrative || {},
      i = (e.completed || []).find((g) => g.id === t.id),
      s = (e.completed || []).filter((g) => g.id !== t.id).at(-1),
      u = s && LEGS.find((g) => g.id === s.id),
      n =
        (u &&
          (s.optionalWaypoints?.length
            ? u.legData.narrative?.via
            : u.legData.narrative?.direct)) ||
        "",
      c = o.arrival || r.arrival,
      l = {
        "letters-1": [
          "Ingrid",
          "Post signed for. I\u2019ve put you down for tomorrow. In pencil.",
        ],
        "cooler-1": [
          "Eirik",
          "Tape\u2019s unbroken. Asta has the ferry crew waiting. Coffee?",
        ],
        "classroom-1": [
          "Liv",
          "They made the wings yellow. Apparently that\u2019s the right colour for a plane.",
        ],
        "catch-1": [
          "Signe",
          "Samples signed. Here\u2019s Anders\u2019s receipt. Forty-seven. Not B.",
        ],
        "ferry-1": [
          "Eirik",
          "Last passenger checked in. The man with the watch has finally stopped looking at it.",
        ],
        "repair-1": [
          "Anders",
          "Forty-seven. Good. I\u2019m not taking that thing apart a third time.",
        ],
        "harbour-1": [
          "Ingrid",
          "Medical staff received the patients at Leknes.",
        ],
        "harbour-2": ["Eirik", "There you are. Eight receipts. You can put your pen down."],
      },
      [m, b] = l[t.id] || ["Operations", c],
      T = (i && (i.optionalWaypoints?.length ? o.via : o.direct)) || "",
      w = o.story || r.story;
    return {
      id: t.id,
      day: t.day,
      totalDays: DAYS.length,
      leg: t.leg,
      legNumber: t.leg + 1,
      legCount: r.legs.length,
      title: r.title,
      note: r.note,
      story: w,
      briefing: w,
      arrival: c,
      handoverWho: m,
      handoverLine: b,
      dispatcher: o.dispatcher || "",
      dispatch: o.dispatch || "",
      decision: o.decision || "",
      routeOutcome: T,
      memory: n,
      cargo: a.cargo,
      departure: a.from,
      destination: a.to,
      fromId: a.from,
      toId: a.to,
      fromName: airportSummary(a.from).name,
      toName: airportSummary(a.to).name,
      from: airportSummary(a.from),
      to: airportSummary(a.to),
      aircraft: a.aircraft,
      recommendedAircraft: a.aircraft,
      allowedAircraft: [...SUPPORTED_AIRCRAFT],
      weather: a.weather,
      light: a.light,
      waypoints: a.beacons.map((g) => makeWaypoint(g, a.required)),
      distance: routeDistance(a.from, a.to),
      physicalDistanceMeters: routeDistance(a.from, a.to),
      sourceDistanceMeters: sourceUnits(routeDistance(a.from, a.to)),
      mapScale: MAP_SCALE,
      coordinateUnits: "source metres",
      status: e.status,
      attemptsThisLeg: e.attemptsThisLeg,
      reason: e.reason,
    };
  }
  function launchOptions(e, t) {
    return {
      missionId: e.id,
      departure: e.departure,
      destination: e.destination,
      aircraft: t,
      weather: e.weather,
      light: e.light,
      route: "free",
      waypoints: e.waypoints,
      from: e.from,
      to: e.to,
    };
  }
  function startSortie(e, { aircraft: t } = {}) {
    let a = currentMission(e);
    return !a || !["ready", "failed", "active"].includes(e.status)
      ? null
      : e.status === "active" && e.attempt
        ? launchOptions(a, e.attempt.aircraft)
        : ((t = SUPPORTED_AIRCRAFT.includes(t) ? t : a.aircraft),
          e.status === "failed" && (e.retries = boundedCount(e.retries + 1)),
          (e.attempts = boundedCount(e.attempts + 1)),
          (e.attemptsThisLeg = boundedCount(e.attemptsThisLeg + 1)),
          (e.status = "active"),
          (e.reason = ""),
          (e.resumeNotice = ""),
          (e.attempt = {
            missionId: a.id,
            aircraft: t,
            initialized: !1,
            departed: !1,
            visited: [],
            last: null,
            startTime: 0,
            distance: 0,
            airborneTime: 0,
            touchdown: null,
            brakingSeen: !1,
            baselineLandings: 0,
            baselineCrashes: 0,
          }),
          launchOptions(a, t));
  }
  function resetSortie(e) {
    return ["ready", "active", "failed"].includes(e.status)
      ? (e.status !== "ready" && (e.retries = boundedCount(e.retries + 1)),
        (e.status = "ready"),
        (e.reason = ""),
        (e.resumeNotice = ""),
        (e.attempt = null),
        !0)
      : !1;
  }
  function continueLeg(e) {
    if (e.pendingArrival || e.status !== "leg-complete") return !1;
    let t = findMissionLeg(e.day, e.leg);
    return !t || e.leg + 1 >= t.dayData.legs.length
      ? !1
      : (e.leg++,
        (e.attemptsThisLeg = 0),
        (e.status = "ready"),
        (e.reason = ""),
        (e.attempt = null),
        !0);
  }
  function continueDay(e) {
    return e.pendingArrival || e.status !== "day-complete" || e.day >= DAYS.length
      ? !1
      : (e.day++,
        (e.leg = 0),
        (e.attemptsThisLeg = 0),
        (e.status = "ready"),
        (e.reason = ""),
        (e.attempt = null),
        !0);
  }
  function result(e, t = {}) {
    return {
      changed: !1,
      checkpoint: null,
      legCompleted: !1,
      dayCompleted: !1,
      finished: e.status === "finished",
      failed: e.status === "failed",
      reason: e.reason,
      status: e.status,
      ...t,
    };
  }
  function failSortie(e, t) {
    return (
      (e.status = "failed"),
      (e.reason = t),
      (e.attempt = null),
      result(e, { changed: !0, failed: !0, reason: t })
    );
  }
  function matchesAirport(e, t, a, r = !0) {
    return (
      nearestAirfield(t, a).id === e &&
      (r ? onRunway(t, a, -sourceUnits(0.2)) : inAirfield(t, a, -sourceUnits(2)))
    );
  }
  function validFlightState(e) {
    return (
      ["x", "y", "z", "speed", "time", "dist", "landings", "crashes"].every((t) =>
        Number.isFinite(e?.[t]),
      ) &&
      e.speed >= 0 &&
      e.time >= 0 &&
      e.dist >= 0 &&
      Number.isInteger(e.landings) &&
      Number.isInteger(e.crashes) &&
      e.landings >= 0 &&
      e.crashes >= 0
    );
  }
  function snapshotFlight(e) {
    return {
      x: e.x,
      y: e.y,
      z: e.z,
      speed: e.speed,
      time: e.time,
      dist: e.dist,
      phase: e.phase,
      landings: e.landings,
      crashes: e.crashes,
    };
  }
  function validateTouchdown(e, t, a) {
    let r = e.landingSample;
    return !r ||
      !Object.isFrozen(r) ||
      r.aircraft !== a.aircraft ||
      r.runway !== t.destination ||
      ![r.x, r.y, r.z, r.time, r.sinkRate, r.speed].every(Number.isFinite) ||
      r.sinkRate < 0 ||
      r.sinkRate > 7.6 ||
      !matchesAirport(t.destination, r.x, r.z) ||
      r.time < a.last.time - 0.1 ||
      r.time > e.time + 0.1 ||
      physicalMetres(Math.hypot(e.x - r.x, e.z - r.z)) >
        Math.max(24, Math.max(a.last.speed, e.speed) * Math.max(0, e.time - r.time) + 18)
      ? !1
      : matchesAirport(t.destination, e.x, e.z, !1);
  }
  function navigationTarget(e, t) {
    let a = currentMission(e);
    if (!a || !["ready", "active"].includes(e.status)) return null;
    let r = e.attempt;
    if (r?.touchdown)
      return {
        name: "Stop on " + a.to.name,
        type: "stop",
        x: a.to.x,
        z: a.to.z,
        y: AIRFIELDS[a.destination].height,
        d: physicalMetres(Math.hypot((t?.x ?? a.to.x) - a.to.x, (t?.z ?? a.to.z) - a.to.z)),
        destination: a.destination,
      };
    let o = a.waypoints.find((i) => i.required && !r?.visited.includes(i.index));
    return o
      ? {
          ...o,
          type: "checkpoint",
          d: physicalMetres(Math.hypot((t?.x ?? o.x) - o.x, (t?.z ?? o.z) - o.z)),
        }
      : {
          ...a.to,
          type: "airport",
          destination: a.destination,
          y: AIRFIELDS[a.destination].height + sourceUnits(180),
          d: physicalMetres(
            Math.hypot((t?.x ?? a.from.x) - a.to.x, (t?.z ?? a.from.z) - a.to.z),
          ),
          optionalWaypoint: a.waypoints.find((i) => !r?.visited.includes(i.index)) || null,
        };
  }
  function campaignStatus(e) {
    let t = currentMission(e);
    return {
      title: TITLE,
      day: e.day,
      leg: e.leg + 1,
      status: e.status,
      completedLegs: e.completed.length,
      totalLegs: LEGS.length,
      attempts: e.attempts,
      retries: e.retries,
      mission: t,
      completedDays: DAYS.filter((a, r) =>
        a.legs.every((o, i) => e.completed.some((s) => s.day === r + 1 && s.leg === i)),
      ).length,
    };
  }
  function updateSortie(e, t) {
    if (e.status !== "active" || !e.attempt) return result(e);
    // The 60 Hz acceptance checks need route data. Build the story briefing
    // only at touchdown and handover. Keep all unvisited beacon heights live.
    const a = findMissionLeg(e.day, e.leg),
      r = e.attempt;
    if (!a || r.missionId !== a.id)
      return failSortie(e, "This sortie no longer matches the current leg. Retry.");
    const { from: departure, to: destination, beacons, required } = a.legData;
    if (
      !validFlightState(t) ||
      t.aircraft !== r.aircraft ||
      !SUPPORTED_AIRCRAFT.includes(t.aircraft)
    )
      return failSortie(e, "Aircraft or flight state changed. Start the same sortie again.");
    if (t.collided || ["crashed", "boundary"].includes(t.phase))
      return failSortie(e, "Sortie interrupted. No delivery credited; retry this leg.");
    if (!r.initialized)
      return !["parked", "taxi"].includes(t.phase) ||
        t.speed > 5 ||
        t.time > 2 ||
        t.landings !== 0 ||
        t.crashes !== 0 ||
        !matchesAirport(departure, t.x, t.z) ||
        physicalMetres(Math.abs(t.y - surfaceElevation(t.x, t.z))) > 12
        ? failSortie(
            e,
            "Start on the scheduled departure runway; an airborne or wrong-airfield spawn is not a delivery.",
          )
        : ((r.initialized = !0),
          (r.last = snapshotFlight(t)),
          (r.startTime = t.time),
          (r.baselineLandings = t.landings),
          (r.baselineCrashes = t.crashes),
          result(e, { changed: !0 }));
    let o = r.last,
      i = t.time - o.time;
    if (
      i < -1e-5 ||
      t.dist < o.dist - 0.05 ||
      t.landings < o.landings ||
      t.crashes !== r.baselineCrashes
    )
      return failSortie(e, "Flight reset or interrupted. No credit; retry this leg.");
    let s = physicalMetres(Math.hypot(t.x - o.x, t.z - o.z)),
      u = physicalMetres(Math.abs(t.y - o.y)),
      n = t.dist - o.dist,
      c = Math.max(o.speed, t.speed, AIRCRAFT_PROFILES[r.aircraft].min) + 4;
    if (
      s > c * Math.max(0, i) + 10 ||
      u > c * Math.max(0, i) + 12 ||
      n > c * Math.max(0, i) + 12 ||
      Math.abs(n - s) > Math.max(14, c * i * 0.35) ||
      (i <= 1e-5 && (s > 1 || n > 1 || u > 1))
    )
      return failSortie(e, "Position or flight distance jumped. No delivery credited.");
    if (t.phase === "airborne" && !r.departed) {
      if (
        !isGroundPhase(o.phase) ||
        !matchesAirport(departure, o.x, o.z, !1) ||
        !t.departed ||
        t.speed < AIRCRAFT_PROFILES[r.aircraft].rotation * 0.8
      )
        return failSortie(e, "Take off from the scheduled runway before attempting delivery.");
      r.departed = !0;
    }
    if (!r.departed && isGroundPhase(t.phase) && !matchesAirport(departure, t.x, t.z, !1))
      return failSortie(e, "The aircraft left the departure airfield before a valid takeoff.");
    r.departed &&
      (o.phase === "airborne" || t.phase === "airborne") &&
      ((r.distance += s), (r.airborneTime += Math.max(0, i)));
    let l = null;
    if (r.departed && t.phase === "airborne") {
      for (const index of beacons) {
        if (r.visited.includes(index)) continue;
        const m = makeWaypoint(index, required);
        if (
          physicalMetres(Math.hypot(t.x - m.x, t.z - m.z)) <= m.radius &&
          physicalMetres(Math.abs(t.y - m.y)) <= m.vertical &&
          physicalMetres(t.y - terrainHeight(t.x, t.z)) >= m.minClearance
        ) {
          (r.visited.push(m.index), (l = m.name));
          break;
        }
      }
    }
    if (t.landings > o.landings || (!r.touchdown && t.phase === "landed")) {
      if (
        !r.departed ||
        t.landings !== o.landings + 1 ||
        t.phase !== "landed" ||
        o.phase !== "airborne"
      )
        return failSortie(e, "No verified airborne-to-touchdown event for this delivery.");
      const mission = currentMission(e);
      if (!validateTouchdown(t, mission, r))
        return failSortie(
          e,
          "Wrong airfield or invalid touchdown. Deliver only at " + mission.to.name + ".",
        );
      if (
        r.distance < mission.distance * 0.89 ||
        r.airborneTime < (mission.distance / AIRCRAFT_PROFILES[r.aircraft].max) * 0.74 ||
        mission.waypoints.some((m) => m.required && !r.visited.includes(m.index))
      )
        return failSortie(e, "Route or airborne travel was incomplete. Retry the sortie.");
      r.touchdown = Object.freeze({ ...t.landingSample });
    }
    if (r.touchdown) {
      if (
        !matchesAirport(destination, t.x, t.z, !1) ||
        t.phase === "airborne" ||
        t.phase === "takeoff"
      )
        return failSortie(
          e,
          "Stop at the destination airport before starting another flight.",
        );
      if (
        (t.brake === !0 && (r.brakingSeen = !0),
        t.phase === "landed" &&
          t.speed <= 0.65 &&
          t.throttle <= 0.08 &&
          r.brakingSeen &&
          matchesAirport(destination, t.x, t.z))
      ) {
        if (e.completed.some((b) => b.id === a.id))
          return failSortie(e, "This delivery was already logged. Do not award it twice.");
        let m = validateCompletedRecord(
          {
            id: a.id,
            day: a.day,
            leg: a.leg,
            from: departure,
            to: destination,
            aircraft: r.aircraft,
            time: t.time - r.startTime,
            distance: r.distance,
            airborneTime: r.airborneTime,
            sinkRate: r.touchdown.sinkRate,
            mapScale: MAP_SCALE,
            optionalWaypoints: r.visited,
          },
          findMissionLeg(a.day, a.leg),
        );
        return m
          ? (e.completed.push(m),
            (e.status = completionStatus(findMissionLeg(a.day, a.leg))),
            (e.reason = ""),
            (e.attempt = null),
            result(e, {
              changed: !0,
              checkpoint: l,
              legCompleted: !0,
              dayCompleted: e.status !== "leg-complete",
              finished: e.status === "finished",
              record: m,
              mission: currentMission(e),
            }))
          : failSortie(e, "Flight record did not pass the delivery checks.");
      }
    }
    return ((r.last = snapshotFlight(t)), result(e, { changed: !!l, checkpoint: l }));
  }
  return Object.freeze({
    title: TITLE,
    characters: CHARACTERS,
    days: DAYS,
    legs: LEGS,
    newCampaign,
    resetCampaign,
    deserializeCampaign,
    serializeCampaign,
    currentMission,
    startSortie,
    resetSortie,
    continueLeg,
    continueDay,
    updateSortie,
    navigationTarget,
    campaignStatus,
    validateCompletedRecord,
  });
}

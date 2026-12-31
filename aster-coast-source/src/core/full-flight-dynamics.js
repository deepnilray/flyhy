// Reconstructed editable source from Flyhy V48 distributed civilian simulator.
// Not a recovery of the original unbundled source, and not a certified aircraft model.
// Includes inherited generic civil aerodynamic/propeller functions: see licenses/
// for exact Gökyüzü and FlightCraft Apache-2.0 provenance and notices.
// All world coordinates are metres at 1:1 (X east-ish, Y up, Z south-ish).
// No renderer, DOM, storage, network, or global state dependencies.
import { integrateBodyAttitude } from "./body-attitude.js";
export const PROP_CONTACTS = Object.freeze(
  [
    [0, -0.55, -1.8],
    [0, -1.19, -4.02],
    [-1.32, 0.13, -4.02],
    [1.32, 0.13, -4.02],
    [0, 0.13, -4.35],
    [-0.89, -1.255, -0.5],
    [0.89, -1.255, -0.5],
    [-5.34, 1.57, -0.85],
    [5.34, 1.57, -0.85],
    [-4.75, 1.57, 0.25],
    [4.75, 1.57, 0.25],
    [-1.95, 0.16, 3.27],
    [1.95, 0.16, 3.27],
    [0, -0.515, 3.32],
    [0, 1.86, 3.16],
    [0, 0.12, 3.95],
  ].map((p) => Object.freeze(p)),
);
export function createFullFlightDynamics(world, {lateralAerodynamics=true}={}) {
  const required = [
    "terrainHeight",
    "inAirfield",
    "surfaceElevation",
    "nearestAirfield",
    "localRunway",
    "runwayElevation",
    "onRunway",
    "limitBoundaryPath",
    "boundaryCue",
    "safeBeacon",
  ];
  for (const key of required)
    if (typeof world?.[key] !== "function") throw Error("Missing world adapter: " + key);
  if (!Array.isArray(world.beacons)) throw Error("Missing world adapter: beacons");
  const {
    terrainHeight,
    inAirfield,
    surfaceElevation,
    nearestAirfield,
    localRunway,
    runwayElevation,
    onRunway,
    limitBoundaryPath,
    boundaryCue,
    safeBeacon,
    beacons: BEACONS,
  } = world;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const sourceUnits = (metres) => metres,
    physicalMetres = (source) => source;
  var AERO_DEG = Math.PI / 180;
  var FOOT_METRES = 0.3048,
    FEET_PER_MINUTE_MPS = FOOT_METRES / 60;
  var clampAero = (r, z, f) => (r < z ? z : r > f ? f : r),
    interpolate = (r, z, f) => r + (z - r) * f,
    smoothStepBetween = (r, z, f) => {
      let t = clampAero((f - r) / (z - r), 0, 1);
      return t * t * (3 - 2 * t);
    };
  function sampleMachTable(table, mach) {
    if (typeof table == "number") return table;
    let f = table.x,
      t = table.y,
      e = f.length;
    if (mach <= f[0]) return t[0];
    if (mach >= f[e - 1]) return t[e - 1];
    let s = 1;
    for (; f[s] < mach; ) s++;
    let v = (mach - f[s - 1]) / (f[s] - f[s - 1]);
    return t[s - 1] + (t[s] - t[s - 1]) * v;
  }
  function interpolateFlaps(detents, flap, result) {
    let t = detents.length;
    flap = clampAero(flap, 0, t - 1);
    let e = Math.min(Math.floor(flap), t - 2 < 0 ? 0 : t - 2),
      s = t > 1 ? flap - e : 0,
      v = detents[e],
      b = detents[Math.min(e + 1, t - 1)],
      V = (X, u = 0) => interpolate(v[X] ?? u, b[X] ?? u, s);
    return (
      (result.dCL = V("dCL")),
      (result.dCLmax = V("dCLmax")),
      (result.dCD = V("dCD")),
      (result.dCm = V("dCm")),
      (result.flap = V("value")),
      (result.slats = V("slats")),
      (result.dAlphaStall = V("dAlphaStall")),
      result
    );
  }
  function buildAerodynamicModel(airframe) {
    let z = airframe.aero,
      f = airframe.wingArea,
      t = airframe.span,
      e = airframe.chord,
      s = (t * t) / f,
      v = z.K ?? 1 / (Math.PI * s * (z.oswald ?? 0.8)),
      b = (z.stallRound ?? 2) * AERO_DEG,
      V = (z.stallRoundNeg ?? z.stallRound ?? 2) * AERO_DEG,
      X = z.postStallDrop ?? 2,
      u = z.CD90 ?? 1.6,
      x = (z.alpha0 ?? 0) * AERO_DEG;
    return {
      AR: s,
      S: f,
      b: t,
      c: e,
      liftParams(d, n, P) {
        ((P.CLa = z.CLalpha * sampleMachTable(z.CLalphaMach ?? 1, d)),
          (P.dCL = n.dCL),
          (P.CLmax = (z.CLmax + n.dCLmax) * sampleMachTable(z.CLmaxMach ?? 1, d)),
          (P.CLmin = z.CLmin ?? -0.8));
        let W = x + (P.CLmax - P.dCL) / P.CLa;
        ((P.alphaStall = W + b), (P.alphaKnee = W - b));
        let a = x + (P.CLmin - P.dCL) / P.CLa;
        return ((P.alphaStallNeg = a - V), (P.alphaKneeNeg = a + V), P);
      },
      CL(d, n) {
        let P = u * Math.sin(d) * Math.cos(d);
        if (d > n.alphaKnee) {
          if (d < n.alphaStall) {
            let l = n.alphaStall - d;
            return n.CLmax - (n.CLa * l * l) / (4 * b);
          }
          let W = n.CLmax - X * (d - n.alphaStall),
            a = smoothStepBetween(n.alphaStall, n.alphaStall + 50 * AERO_DEG, d);
          return Math.max(W, P) * (1 - a) + P * a;
        }
        if (d < n.alphaKneeNeg) {
          if (d > n.alphaStallNeg) {
            let l = d - n.alphaStallNeg;
            return n.CLmin + (n.CLa * l * l) / (4 * V);
          }
          let W = n.CLmin + X * (n.alphaStallNeg - d),
            a = smoothStepBetween(-n.alphaStallNeg, -n.alphaStallNeg + 50 * AERO_DEG, -d);
          return Math.min(W, P) * (1 - a) + P * a;
        }
        return n.CLa * (d - x) + n.dCL;
      },
      groundEffect(d) {
        let n = Math.max(d, 0.1) / t;
        if (n > 1.5) return 1;
        let P = 33 * n * Math.sqrt(n);
        return P / (1 + P);
      },
      drag(d, n) {
        let { alpha: P, M: W, cfg: a, lp: l } = d,
          q = d.CL,
          m = v * sampleMachTable(z.KMach ?? 1, W),
          H =
            (z.CD0Mach ? sampleMachTable(z.CD0Mach, W) : z.CD0) +
            a.dCD +
            d.gear * (z.gearCD ?? 0.015) +
            d.spoilers * (z.spoilerCD ?? 0.05) +
            d.speedbrake * (z.speedbrakeCD ?? 0.05);
        if (z.mdd) {
          let L = z.mdd - 0.108 - 0.1 * (q - 0.5);
          W > L && (H += Math.min(0.1, 20 * Math.pow(W - L, 4)));
        }
        let c = m * q * q * d.phiGE;
        if (z.suction && P > 0) {
          let L = smoothStepBetween(z.suction[0] * AERO_DEG, z.suction[1] * AERO_DEG, P),
            h = q * Math.tan(Math.min(P, 80 * AERO_DEG));
          h > c && (c += (h - c) * L);
        }
        let A = H + c,
          M = Math.abs(P),
          Y = P >= 0 ? l.alphaStall : -l.alphaStallNeg,
          p = smoothStepBetween(Y - b, Y + 12 * AERO_DEG, M);
        if (p > 0) {
          let L = Math.sin(M),
            h = H + u * L * L;
          h > A && (A += (h - A) * p);
        }
        let T = Math.sin(d.beta);
        return ((A += 0.9 * Math.abs(z.CYb ?? 0.8) * T * T), (n.CD = A), (n.K = m), A);
      },
      moments(d, n) {
        let { alpha: P, beta: W, M: a, lp: l } = d,
          q = Math.abs(P),
          m = Math.sin(P),
          H = sampleMachTable(z.CmalphaMach ?? z.Cmalpha, a),
          c = (z.Cm0 ?? 0) + d.cfg.dCm + H * m + (z.Cmq ?? -10) * d.qhat,
          A = Math.max(0, P - l.alphaStall);
        ((c += (z.CmStall ?? -0.5) * Math.min(A, 30 * AERO_DEG)),
          z.CmHighAlpha &&
            (c += z.CmHighAlpha.k * Math.max(0, P - z.CmHighAlpha.alpha * AERO_DEG)));
        let M = Math.max(0, l.alphaStallNeg - P);
        ((c += -(z.CmStall ?? -0.5) * Math.min(M, 30 * AERO_DEG)),
          (c += (z.CmSpoiler ?? 0) * d.spoilers),
          (n.Cm = c),
          (n.Cmde =
            sampleMachTable(z.CmdeMach ?? z.Cmde, a) *
            (1 - 0.45 * smoothStepBetween(25 * AERO_DEG, 70 * AERO_DEG, q))));
        let Y = smoothStepBetween(l.alphaStall - 1 * AERO_DEG, l.alphaStall + 8 * AERO_DEG, P),
          p = (z.Clp ?? -0.4) * (1 - (z.ClpStallLoss ?? 0.7) * Y),
          T =
            (z.Cnb ?? 0.1) *
            (1 -
              (z.CnbHighAlphaLoss ?? 0.6) *
                smoothStepBetween(
                  (z.CnbAlpha ?? 25) * AERO_DEG,
                  ((z.CnbAlpha ?? 25) + 25) * AERO_DEG,
                  q,
                ));
        ((n.Cl = (z.Clb ?? -0.08) * Math.sin(W) + p * d.phat + (z.Clr ?? 0.1) * d.rhat),
          Y > 0 &&
            (n.Cl += (z.wingDrop ?? 0.02) * Y * clampAero(Math.sin(W) * 8 + d.phat * 25, -1, 1)),
          (n.Cn = T * Math.sin(W) + (z.Cnr ?? -0.15) * d.rhat + (z.Cnp ?? -0.03) * d.phat),
          (n.CY = (z.CYb ?? -0.8) * Math.sin(W)),
          (n.CYdr = z.CYdr ?? 0.1));
        let L = z.rollQref ? 1 / (1 + d.qbar / z.rollQref) : 1;
        return (
          (n.Clda = (z.Clda ?? 0.06) * L * (1 - 0.6 * Y) * sampleMachTable(z.CldaMach ?? 1, a)),
          (n.Cndr =
            (z.Cndr ?? 0.05) * (1 - 0.5 * smoothStepBetween(30 * AERO_DEG, 70 * AERO_DEG, q))),
          (n.Cnda = z.Cnda ?? 0),
          (n.Cldr = z.Cldr ?? 0),
          n
        );
      },
    };
  }
  var TABLE_DEG = Math.PI / 180,
    modelCache = new WeakMap(),
    taxiModelCache = new WeakMap(),
    clampTable = (r, z, f) => Math.max(z, Math.min(f, r));
  function conventionalModel(model, inFlight) {
    // Ground roll can produce extreme air-relative angles in a near-stationary crosswind.
    const cache = inFlight ? modelCache : taxiModelCache;
    let z = cache.get(model);
    if (z) return z;
    let f = [
        { value: 0, dCL: 0, dCLmax: 0, dCD: 0, dCm: 0 },
        {
          value: 1,
          dCL: model.flapLift * 0.65,
          dCLmax: model.flapLift,
          dCD: model.flapDrag,
          dCm: 0,
        },
      ],
      t = buildAerodynamicModel({
        wingArea: model.area,
        span: model.span,
        chord: model.chord,
        aero: {
          CLalpha: model.clSlope,
          alpha0: -model.cl0 / model.clSlope / TABLE_DEG,
          CLmax: model.clMax,
          CLmin: -model.clMax * 0.78,
          stallRound: 1.6,
          postStallDrop: inFlight ? (model.fixedGear ? 2.65 : 3.45) : 3.1,
          CD90: 1.6,
          CD0: model.cd0,
          oswald: model.efficiency,
          gearCD: model.gearDrag,
          CYb: -model.sideSlope,
          mdd: model.compressMach + 0.108,
        },
      });
    return ((z = { detents: f, model: t }), cache.set(model, z), z);
  }
  function conventionalCoefficients(model, alpha, flaps = 0, gear = 0, mach = 0, height = 1 / 0, inFlight = true, beta = 0) {
    let { detents: v, model: b } = conventionalModel(model, inFlight),
      V = interpolateFlaps(v, clampTable(flaps, 0, 1), {});
    V.dCD = model.flapDrag * flaps * flaps;
    let X = b.liftParams(mach, V, {}),
      u = b.CL(alpha, X),
      x = b.groundEffect(height),
      Z = {};
    return (
      b.drag(
        {
          alpha: alpha,
          beta,
          M: mach,
          CL: u,
          phiGE: x,
          gear: gear,
          spoilers: 0,
          speedbrake: 0,
          cfg: V,
          lp: X,
          qbar: 0,
        },
        Z,
      ),
      {
        cl: u,
        cd: Z.CD,
        clMax: X.CLmax,
        stallAlpha: X.alphaStall,
        // Inverted stall starts at the negative CL limit, not the positive one.
        postStall: clampTable(Math.max(alpha-X.alphaStall, X.alphaStallNeg-alpha) / (26 * TABLE_DEG), 0, 1),
        stallAlphaNeg: X.alphaStallNeg,
        groundEffect: 1 - x,
        induced: Z.K * u * u * x,
        inducedFactor: Z.K * x,
        aspectRatio: b.AR,
        stalled: alpha > X.alphaStall || alpha < X.alphaStallNeg,
      }
    );
  }
  var propThrustCurve = [
      [0, 0.105],
      [0.3, 0.093],
      [0.6, 0.066],
      [0.9, 0.025],
      [1.1, 0],
      [1.4, -0.025],
      [3, -0.04],
    ],
    propPowerCurve = [
      [0, 0.055],
      [0.3, 0.052],
      [0.6, 0.047],
      [0.9, 0.038],
      [1.1, 0.03],
      [1.4, 0.022],
      [3, 0.022],
    ],
    propDensityCurve = [
      [0, 0],
      [0.25, 0.25],
      [0.5, 0.5],
      [0.75, 0.75],
      [1, 1],
      [1.5, 1.5],
    ];
  function samplePairTable(table, value) {
    if (!Number.isFinite(value) || value <= table[0][0]) return table[0][1];
    for (let f = 1; f < table.length; f++) {
      let [t, e] = table[f],
        [s, v] = table[f - 1];
      if (value <= t) return v + ((e - v) * (value - s)) / (t - s);
    }
    return table.at(-1)[1];
  }
  function propellerThrust(model, airspeed, power, density, propCommand = 1, diameter = 2.64) {
    let v = clampTable(density, 0.01, 2),
      b = clampTable(airspeed, 0, 500),
      V = clampTable(propCommand, 0, 1);
    if (V === 0) return { thrust: -0.5 * v * b * b * 0.1, rpm: (b / (1.5 * diameter)) * 60 };
    let X =
        (1800 + (model.power - 1800) * clampTable(power, 0, 1)) *
        samplePairTable(propDensityCurve, v / 1.225) *
        V,
      u = 5,
      x = 2800 / 60;
    for (let n = 0; n < 40; n++) {
      let P = (u + x) * 0.5,
        W = b / (P * diameter);
      samplePairTable(propPowerCurve, W) * v * P * P * P * diameter ** 5 > X ? (x = P) : (u = P);
    }
    let Z = (u + x) * 0.5,
      d = b / (Z * diameter);
    return { thrust: samplePairTable(propThrustCurve, d) * v * Z * Z * diameter ** 4, rpm: Z * 60 };
  }
  var GRAVITY = 9.80665,
    DEG = Math.PI / 180,
    AIR_GAS_CONSTANT = 287.05287,
    SEA_LEVEL_DENSITY = 1.225,
    SEA_LEVEL_PRESSURE = 101325,
    SEA_LEVEL_SOUND_SPEED = Math.sqrt(1.4 * AIR_GAS_CONSTANT * 288.15),
    wrapAngle = (r) => Math.atan2(Math.sin(r), Math.cos(r)),
    smoothFraction = (r) => ((r = clamp(r, 0, 1)), r * r * (3 - 2 * r)),
    damp = (r, z, f, t) => z + (r - z) * Math.exp(-f * t),
    dot = (r, z) => r[0] * z[0] + r[1] * z[1] + r[2] * z[2],
    subtract = (r, z) => r.map((f, t) => f - z[t]),
    scaleVector = (r, z) => r.map((f) => f * z),
    add = (r, z) => r.map((f, t) => f + z[t]),
    magnitude = (r) => Math.hypot(...r),
    normalizeOr = (r, z) => {
      let f = magnitude(r);
      return f > 1e-8 ? scaleVector(r, 1 / f) : z;
    },
    AIRCRAFT_MODELS = Object.freeze({
      prop: Object.freeze({
        mass: 1450,
        area: 17.5,
        span: 10.68,
        chord: 1.64,
        efficiency: 0.8,
        cd0: 0.034,
        cl0: 0.24,
        clSlope: 4.85,
        clMax: 1.46,
        alphaStall: 15 * DEG,
        flapLift: 0.45,
        flapDrag: 0.075,
        gearDrag: 0.018,
        fixedGear: !0,
        power: 22e4,
        propEfficiency: 0.82,
        staticThrust: 3550,
        spoolUp: 2,
        spoolDown: 2.5,
        ix: 2850,
        iy: 2400,
        iz: 4150,
        rollMoment: 0.047,
        pitchMoment: 0.125,
        yawMoment: 0.035,
        rollDamp: 0.55,
        pitchDamp: 8,
        yawDamp: 0.35,
        pitchStability: 0.62,
        weathercock: 0.17,
        sideSlope: 0.72,
        compressMach: 0.62,
        maxMach: 0.63,
        rotMax: 0.2,
        maxAltitude: 7200,
      }),
      jet: Object.freeze({
        mass: 5050,
        area: 27.5,
        span: 11.758,
        chord: 2.34,
        efficiency: 0.78,
        cd0: 0.025,
        cl0: 0.18,
        clSlope: 4.6,
        clMax: 1.55,
        alphaStall: 16 * DEG,
        flapLift: 0.54,
        flapDrag: 0.085,
        gearDrag: 0.03,
        thrust: 26700,
        staticThrust: 26700,
        spoolUp: 0.55,
        spoolDown: 0.85,
        ix: 18500,
        iy: 25500,
        iz: 39e3,
        rollMoment: 0.043,
        pitchMoment: 0.19,
        yawMoment: 0.032,
        rollDamp: 0.6,
        pitchDamp: 10,
        yawDamp: 0.46,
        pitchStability: 0.65,
        weathercock: 0.15,
        sideSlope: 0.75,
        compressMach: 0.73,
        maxMach: 0.89,
        rotMax: 0.19,
        maxAltitude: 7200,
      }),
      concorde: Object.freeze({
        mass: 126e3,
        area: 358,
        span: 24.64,
        chord: 14.5,
        efficiency: 0.72,
        cd0: 0.02,
        cl0: 0.08,
        clSlope: 2.9,
        clMax: 1.05,
        alphaStall: 21 * DEG,
        flapLift: 0,
        flapDrag: 0,
        gearDrag: 0,
        airborneOnly: !0,
        thrust: 533e3,
        staticThrust: 533e3,
        spoolUp: 0.45,
        spoolDown: 0.65,
        ix: 48e5,
        iy: 3e7,
        iz: 32e6,
        rollMoment: 0.028,
        pitchMoment: 0.17,
        yawMoment: 0.025,
        rollDamp: 0.42,
        pitchDamp: 7,
        yawDamp: 0.3,
        pitchStability: 0.49,
        weathercock: 0.1,
        sideSlope: 0.52,
        compressMach: 0.82,
        maxMach: 1.14,
        rotMax: 0,
        maxAltitude: 7200,
      }),
    });
  function atmosphere(altitude) {
    let z = clamp(Number(altitude) || 0, -500, 2e4),
      f = 288.15 - 0.0065 * Math.min(z, 11e3),
      t =
        SEA_LEVEL_DENSITY *
        Math.pow(f / 288.15, 4.25588) *
        Math.exp(-Math.max(0, z - 11e3) / 6341.6),
      e = t * AIR_GAS_CONSTANT * f,
      s = Math.sqrt(1.4 * AIR_GAS_CONSTANT * f);
    return {
      temperature: f,
      density: t,
      pressure: e,
      speedOfSound: s,
      densityRatio: t / SEA_LEVEL_DENSITY,
    };
  }
  function pitotPressureRatio(mach) {
    let z = mach * mach;
    return mach <= 1
      ? Math.pow(1 + 0.2 * z, 3.5)
      : Math.pow(1.2 * z, 3.5) * Math.pow(2.4 / (2.8 * z - 0.4), 2.5);
  }
  function instrumentValues(airspeed, altitude) {
    airspeed = Math.max(0, Number(airspeed) || 0);
    let f = atmosphere(altitude),
      t = airspeed / f.speedOfSound,
      e = f.pressure * (pitotPressureRatio(t) - 1),
      s = 1 + e / SEA_LEVEL_PRESSURE,
      v = 0,
      b = Math.max(2, t + 1);
    for (let u = 0; u < 30; u++) {
      let x = (v + b) * 0.5;
      pitotPressureRatio(x) > s ? (b = x) : (v = x);
    }
    let V = (v + b) * 0.5 * SEA_LEVEL_SOUND_SPEED,
      X = airspeed * Math.sqrt(f.densityRatio);
    return {
      tas: airspeed,
      ias: V,
      cas: V,
      eas: X,
      mach: t,
      density: f.density,
      densityRatio: f.densityRatio,
      speedOfSound: f.speedOfSound,
      pressure: f.pressure,
      temperature: f.temperature,
      tasKnots: airspeed * 1.943844,
      iasKnots: V * 1.943844,
    };
  }
  function orientationBasis(heading, pitch, bank) {
    let t = Math.sin(heading),
      e = Math.cos(heading),
      s = Math.sin(pitch),
      v = Math.cos(pitch),
      b = Math.sin(bank),
      V = Math.cos(bank),
      X = [t * v, s, -e * v],
      u = [e, 0, t],
      x = [-t * s, v, e * s];
    return {
      f: X,
      r: add(scaleVector(u, V), scaleVector(x, b)),
      u: add(scaleVector(x, V), scaleVector(u, -b)),
    };
  }
  function windVector(state, input = {}) {
    let f = input.wind;
    if (f && [f.x, f.y, f.z].every(Number.isFinite)) return [f.x, f.y, f.z];
    let t = {
        clear: [0, 0, 0],
        overcast: [3, 0, -1.5],
        rain: [5, 0.1, -3],
        snow: [4, -0.1, -2],
        storm: [10, 0, -6],
        maritime: [6, 0, -4],
      }[input.weather] || [0, 0, 0],
      e =
        { clear: 0, overcast: 0.5, rain: 1, snow: 0.8, storm: 3.2, maritime: 1.8 }[input.weather] ||
        0,
      s = state.time || 0;
    return [
      t[0] + e * Math.sin(s * 0.37 + state.x * 9e-4),
      t[1] + e * 0.25 * Math.sin(s * 0.71 + state.z * 0.0013),
      t[2] + e * 0.7 * Math.sin(s * 0.53 + state.z * 6e-4),
    ];
  }
  var flapFraction = (r) => clamp(r.flaps || 0, 0, 1);
  function aeroCoefficients(model, alpha, flaps = 0, gear = 0, mach = 0, height = 1 / 0, inFlight = true, beta = 0) {
    if (!model.airborneOnly)
      return conventionalCoefficients(model, alpha, flaps, gear, mach, height, inFlight, beta);
    let v = Math.abs(alpha),
      b = model.alphaStall + flaps * 2 * DEG,
      V = model.clMax + model.flapLift * flaps,
      X = model.cl0 + model.flapLift * 0.65 * flaps + model.clSlope * alpha,
      u = clamp(X, -V * 0.78, V),
      x = smoothFraction((v - b) / (26 * DEG)),
      Z = u * (1 - 0.68 * x),
      d = (model.span * model.span) / model.area,
      n = 1 / (Math.PI * d * model.efficiency),
      P = Math.max(0, height),
      W = 1 / (1 + Math.pow((16 * P) / model.span, 2)),
      a = n * Z * Z * (1 - 0.58 * W),
      l =
        0.095 *
        smoothFraction(
          (mach - model.compressMach) / Math.max(0.2, model.maxMach - model.compressMach),
        ),
      q = model.cd0 + model.flapDrag * flaps * flaps + model.gearDrag * gear + a + 0.46 * x + l;
    return {
      cl: Z,
      cd: q,
      clMax: V,
      stallAlpha: b,
      postStall: x,
      groundEffect: W,
      induced: a,
      aspectRatio: d,
      stalled: v > b,
    };
  }
  function availableThrust(model, airspeed, air) {
    return model.power
      ? Math.max(1, propellerThrust(model, airspeed, 1, air.density).thrust)
      : model.thrust *
          Math.pow(air.densityRatio, 0.66) *
          Math.max(0.55, 1 - 0.24 * (airspeed / 260));
  }
  const effectiveControl=(a,input)=>a*(.66+.34*a*a)*clamp(Number(input.sensitivity)||1,.55,1.35);
  // Split a conventional wing into two equal panels at quarter-span arms.
  // Their opposite lift increments give the existing aileron rolling moment.
  // Averaging K*(CL +/- delta)^2 adds drag. The difference gives adverse yaw.
  // Body convention here is roll right-wing up and yaw nose right.
  function rollResponse(state,input,model,coef){
    const separation=separationResponse(model,coef);
    const roll=model.rollMoment*effectiveControl(state.controlRoll||0,input)*
      (1-separation*(model.fixedGear ? .55 : .72));
    const delta=lateralAerodynamics&&state.phase==='airborne'&&!model.airborneOnly?4*roll*(1-separation):0;
    const k=coef.inducedFactor||0;
    return {roll,drag:k*delta*delta,yaw:.5*k*coef.cl*delta};
  }
  function forceSnapshot(state, input, model, surfaceY) {
    let e = orientationBasis(state.heading, state.pitch, state.roll),
      s = windVector(state, input),
      v = [state.vx || 0, state.vy || 0, state.vz || 0],
      b = subtract(v, s),
      V = magnitude(b),
      X = normalizeOr(b, e.f),
      u = Math.asin(clamp(dot(X, e.r), -1, 1)),
      x = Math.atan2(-dot(b, e.u), dot(b, e.f)),
      Z = atmosphere(physicalMetres(state.y)),
      d = 0.5 * Z.density * V * V,
      n = Math.max(0, physicalMetres(state.y - surfaceY)),
      P = aeroCoefficients(model, x, flapFraction(state), state.gear || 0, V / Z.speedOfSound, n, state.phase === "airborne",lateralAerodynamics&&state.phase==="airborne"?u:0),
      aileron=rollResponse(state,input,model,P),
      W = d * model.area * P.cl,
      a = d * model.area * (P.cd+aileron.drag),
      prop = model.power ? propellerThrust(model, V, state.engineSpool || 0, Z.density) : null,
      l = prop
        ? prop.thrust
        : availableThrust(model, V, Z) * (0.025 + 0.975 * clamp(state.engineSpool || 0, 0, 1)),
      q = normalizeOr(subtract(e.u, scaleVector(X, dot(e.u, X))), e.u),
      m = normalizeOr(subtract(e.r, scaleVector(X, dot(e.r, X))), e.r),
      H = -d * model.area * model.sideSlope * clamp(u, -0.65, 0.65),
      c = add(
        add(scaleVector(q, W), scaleVector(X, -a)),
        add(scaleVector(e.f, l), scaleVector(m, H)),
      );
    return {
      aileron,
      axes: e,
      wind: s,
      v,
      av: b,
      tas: V,
      beta: u,
      alpha: x,
      air: Z,
      q: d,
      coef: P,
      lift: W,
      drag: a,
      thrust: l,
      propRPM: prop?.rpm,
      force: c,
      available: availableThrust(model, V, Z),
      height: n,
    };
  }
  function updateInstruments(state, forces, onGround = !1) {
    let { tas: t, wind: e, alpha: s, beta: v, coef: b, q: V, lift: X, drag: u, thrust: x } = forces,
      Z = instrumentValues(t, physicalMetres(state.y));
    ((state.tas = t),
      (state.ias = Z.ias),
      (state.eas = Z.eas),
      (state.mach = Z.mach),
      (state.groundSpeed = Math.hypot(state.vx, state.vz)),
      (state.speed = onGround ? state.groundSpeed : t),
      (state.track = wrapAngle(Math.atan2(state.vx, -state.vz))),
      (state.gamma = Math.atan2(forces.av[1], Math.hypot(forces.av[0], forces.av[2]))),
      (state.vertical = state.vy),
      (state.alpha = s),
      (state.beta = v),
      (state.load = X / (AIRCRAFT_MODELS[state.aircraft].mass * GRAVITY)),
      (state.stall = b.stalled && t > 12),
      (state.stallGuard = !1),
      (state.wind = { x: e[0], y: e[1], z: e[2] }),
      (state.dynamicPressure = V),
      (state.liftForce = X),
      (state.dragForce = u),
      (state.thrustForce = x),
      (state.groundEffect = b.groundEffect),
      (state.cl = b.cl),
      (state.cd = b.cd));
    if(Number.isFinite(forces.propRPM)) state.rpm=forces.propRPM;
  }
  function updateControls(state, input, dt, model, onGround) {
    ((state.controlRoll = damp(
      state.controlRoll || 0,
      clamp(Number(input.roll) || 0, -1, 1),
      12,
      dt,
    )),
      (state.controlPitch = damp(
        state.controlPitch || 0,
        clamp(Number(input.pitch) || 0, -1, 1),
        12,
        dt,
      )),
      (state.controlRudder = damp(
        state.controlRudder || 0,
        clamp(Number(input.rudder) || 0, -1, 1),
        12,
        dt,
      )),
      (state.throttle = clamp(
        (state.throttle || 0) + (Number(input.throttle) || 0) * dt * 0.65,
        0,
        1,
      )),
      Number.isFinite(input.throttleSet) && (state.throttle = clamp(input.throttleSet, 0, 1)),
      (state.engineSpool = damp(
        state.engineSpool || 0,
        state.throttle,
        state.throttle > state.engineSpool ? model.spoolUp : model.spoolDown,
        dt,
      )),
      (state.brake = !!input.brake),
      Number.isFinite(input.trimSet)
        ? (state.trimAlpha = clamp(input.trimSet, -0.1, 0.24))
        : (state.trimAlpha = clamp(
            (state.trimAlpha || 0) + clamp(Number(input.trim) || 0, -1, 1) * 0.035 * dt,
            -0.1,
            0.24,
          )),
      Number.isFinite(input.flaps) &&
        !model.airborneOnly &&
        (state.flapTarget = clamp(input.flaps, 0, 1)),
      model.fixedGear || onGround
        ? (state.gearTarget = 1)
        : model.airborneOnly
          ? (state.gearTarget = 0)
          : input.gear !== void 0 && (state.gearTarget = input.gear ? 1 : 0),
      (state.flaps = damp(state.flaps || 0, state.flapTarget || 0, 1.35, dt)),
      (state.gear = damp(state.gear || 0, state.gearTarget || 0, 1.4, dt)),
      Math.abs(state.gear - state.gearTarget) < 0.001 && (state.gear = state.gearTarget));
    if(!model.power) {
      state.rpm = damp(state.rpm || 850, 850 + 2050 * state.engineSpool, 2, dt);
      state.propPhase=((state.propPhase||0)+(state.rpm*Math.PI/30)*dt)%(Math.PI*2);
    }
  }
  function initializeFullFlight(state, geometry, input = {}) {
    let t = AIRCRAFT_MODELS[state.aircraft] || AIRCRAFT_MODELS.prop,
      e = geometry.isGround(state),
      s = atmosphere(physicalMetres(state.y)),
      v = e ? 0 : state.speed;
    if (
      ((state.physicsMode = "full"),
      (state.flightModel = "force-moment-si-v1"),
      (state.flaps = state.flapTarget = e && !t.airborneOnly ? 0.45 : 0),
      (state.gear = state.gearTarget = t.fixedGear || e ? 1 : 0),
      (state.trimAlpha = e && !t.airborneOnly ? (t.fixedGear ? 0.09 : 0.07) : 0),
      (state.beta = 0),
      (state.controlRudder = 0),
      (state.engineSpool = e ? 0 : state.throttle),
      e)
    )
      state.trimAlpha = t.fixedGear ? 0.105 : 0.135;
    else {
      let V = t.mass * GRAVITY,
        X = Math.sqrt((2 * V) / (s.density * t.area * t.clMax)) * 1.22,
        u = 0,
        x = 0,
        Z = 0;
      for (let d = 0; d < 14; d++) {
        let n = 0.5 * s.density * v * v;
        u = clamp((V / Math.max(n * t.area, 1) - t.cl0) / t.clSlope, -0.06, t.alphaStall * 0.9);
        for (let P = 0; P < 8; P++) {
          let W = aeroCoefficients(t, u, 0, state.gear, v / s.speedOfSound, 1e3),
            a = n * t.area * W.cd,
            l = a / Math.max(0.8, Math.cos(u)),
            q = availableThrust(t, v, s);
          if (((Z = (l / q - 0.025) / 0.975), t.power)) {
            let m = 0,
              H = 1;
            for (let c = 0; c < 24; c++) {
              let A = (m + H) * 0.5;
              propellerThrust(t, v, A, s.density).thrust > l ? (H = A) : (m = A);
            }
            Z = l > q ? 1 + (l - q) / Math.max(1, q) : (m + H) * 0.5;
          }
          ((x = clamp(Z, 0, 1)),
            (u = clamp(
              ((V - l * Math.sin(u)) / Math.max(n * t.area, 1) - t.cl0) / t.clSlope,
              -0.1,
              t.alphaStall * 0.95,
            )));
        }
        if (Z <= 0.96 || v <= X) break;
        v = Math.max(X, v * 0.94);
      }
      ((state.pitch = state.trimAlpha = u),
        (state.alpha = u),
        (state.gamma = state.vertical = 0),
        (state.throttle = state.engineSpool = x),
        (state.fullSpawnAdjusted = Math.abs(v - state.speed) > 0.05));
    }
    let b = windVector(state, input);
    return (
      (state.vx = Math.sin(state.heading) * v + (e ? 0 : b[0])),
      (state.vz = -Math.cos(state.heading) * v + (e ? 0 : b[2])),
      (state.vy = e ? 0 : b[1]),
      (state.rollRate = state.pitchRate = state.yawRate = 0),
      (state.groundSpeed = v),
      (state.fullInitialized = !0),
      (state.energyHeight = physicalMetres(state.y) + (v * v) / (2 * GRAVITY)),
      (state.gearDown = state.gear > 0.95),
      (state.gearInTransit = !1),
      (state.brake = !1),
      updateInstruments(state, forceSnapshot(state, input, t, terrainHeight(state.x, state.z)), e),
      state
    );
  }
  function crashFullFlight(state, geometry) {
    (geometry.crash(state),
      (state.vx =
        state.vy =
        state.vz =
        state.tas =
        state.ias =
        state.eas =
        state.mach =
        state.groundSpeed =
        state.engineSpool =
          0));
  }
  function surfaceForCollision(state, input, x, t) {
    return inAirfield(x, t)
      ? surfaceElevation(x, t)
      : Math.max(surfaceElevation(x, t), input.surfaceHeight?.(x, t) ?? -1 / 0);
  }
  function rotatedContactFloor(state, input, contacts) {
    let t = Math.cos(state.pitch),
      e = Math.sin(state.pitch),
      s = Math.sin(state.roll),
      v = Math.cos(state.roll),
      b = Math.sin(state.heading),
      V = Math.cos(state.heading),
      X = -1 / 0;
    for (let [u, x, Z] of contacts) {
      let d = u * v - x * s,
        n = u * s + x * v,
        P = n * t - Z * e,
        W = n * e + Z * t;
      X = Math.max(
        X,
        surfaceForCollision(
          state,
          input,
          state.x + sourceUnits(d * V - W * b),
          state.z + sourceUnits(d * b + W * V),
        ) - sourceUnits(P),
      );
    }
    return X;
  }
  function updateWarnings(state, forces, model, geometry) {
    let e = Math.sqrt(
        (2 * model.mass * GRAVITY) /
          (Math.max(0.1, forces.air.density) * model.area * forces.coef.clMax),
      ),
      s = e * Math.sqrt(Math.max(1, Math.abs(state.load) || 1)),
      v = forces.tas / Math.max(1, s);
    ((state.stallSpeed = e),
      (state.loadFactorStallSpeed = s),
      (state.stallMargin = v),
      (state.gearDown = state.gear > 0.95),
      (state.gearInTransit = Math.abs(state.gear - state.gearTarget) > 0.02),
      (state.warning = state.stall
        ? "STALL \xB7 REDUCE ANGLE OF ATTACK"
        : v < 1.16
          ? "LOW AIRSPEED"
          : state.mach > model.maxMach
            ? "HIGH MACH \xB7 REDUCE THRUST"
            : state.load > 3.8
              ? "HIGH LOAD FACTOR"
              : state.load < -0.8
                ? "NEGATIVE LOAD"
                : ""),
      (state.energyHeight = physicalMetres(state.y) + (forces.tas * forces.tas) / (2 * GRAVITY)),
      geometry.isGround(state) && (state.warning = (state.phase === "landed", "")));
  } // SI units. The runway height increases along LOCAL +Z (opposite the published heading).
  function runwayRate(r, vx, vz) {
    const a = nearestAirfield(r.x, r.z);
    return a.slope * (vz * Math.cos(a.heading) - vx * Math.sin(a.heading));
  }
  function closing(r, vx, vz, vy) {
    return vy - runwayRate(r, vx, vz);
  }
  function tyreGrip(input) {
    const dry = {
      clear: 0.64,
      overcast: 0.62,
      rain: 0.38,
      snow: 0.24,
      storm: 0.32,
      maritime: 0.46,
    };
    return input.weather !== "snow" && Number.isFinite(input.wetness)
      ? 0.64 - 0.26 * clamp(input.wetness, 0, 1)
      : (dry[input.weather] ?? 0.64);
  }
  // Resolve acceleration in wheel axes. Braking and lateral correction share a friction circle.
  function wheelStep(r, input, dt, model, aero) {
    const sin = Math.sin(r.heading),
      cos = Math.cos(r.heading);
    const longitudinal = r.vx * sin - r.vz * cos,
      side = r.vx * cos + r.vz * sin;
    const normal = Math.max(0, GRAVITY - aero.force[1] / model.mass);
    const grip = normal * tyreGrip(input);
    const pressure = clamp(Number(input.brakePressure ?? (r.brake ? 1 : 0)), 0, 1);
    const brake = grip * pressure * 0.97;
    const limit = Math.sqrt(Math.max(0, grip * grip - brake * brake));
    const forwardForce = (aero.force[0] * sin - aero.force[2] * cos) / model.mass;
    const lateralForce = (aero.force[0] * cos + aero.force[2] * sin) / model.mass;
    const forward = Math.max(
      0,
      longitudinal +
        dt * (forwardForce - GRAVITY * runwayRate(r, sin, -cos) - normal * 0.023 - brake),
    );
    const freeSide = side + dt * (lateralForce - GRAVITY * runwayRate(r, cos, sin));
    const slip = freeSide - clamp(freeSide, -limit * dt, limit * dt);
    r.vx = forward * sin + slip * cos;
    r.vz = -forward * cos + slip * sin;
    r.vy = runwayRate(r, r.vx, r.vz);
    return Math.hypot(forward, slip);
  }

  // Approach-specific terrain-warning envelope. Collision detection remains independent.
  function safeRunwayApproach(r, input, path, profile, full, contactFloor) {
    if (r.aircraft === "concorde" || r.stall || r.stallGuard) return false;
    const a = nearestAirfield(r.x, r.z),
      pos = localRunway(a, r.x, r.z),
      cos = Math.cos(a.heading),
      sin = Math.sin(a.heading);
    const latV = path.vx * cos + path.vz * sin,
      alongV = path.vz * cos - path.vx * sin;
    const dir = alongV < 0 ? 1 : -1,
      along = -alongV * dir,
      heading = a.heading + (dir === 1 ? 0 : Math.PI);
    const width = a.runwayWidth / 2 - sourceUnits(2),
      edge = a.runwayLength / 2 - sourceUnits(2);
    const speed = full ? r.tas : r.speed,
      vy = full ? r.vy : r.vertical;
    if (
      !Number.isFinite(speed + vy + along) ||
      along < 18 ||
      Math.abs(r.roll) > (9 * Math.PI) / 180 ||
      Math.abs(wrapAngle(r.heading - heading)) > (12 * Math.PI) / 180 ||
      Math.abs(Math.atan2(latV, along)) > (15 * Math.PI) / 180 ||
      Math.abs(pos.x) > width ||
      Math.abs(r.pitch - profile.groundPitch) > (18 * Math.PI) / 180 ||
      speed < (full ? r.stallSpeed : profile.stall) ||
      speed > (full ? 1.55 * r.stallSpeed : profile.landing) ||
      (full && r.gear <= 0.95)
    )
      return false;
    const directed = pos.z * dir,
      entry = Math.max(0, physicalMetres(directed - edge)),
      remaining = physicalMetres(directed + edge);
    if (remaining <= 0 || entry > 450) return false;
    // Estimate lowest-gear clearance against the runway's *extended* surface.
    const gearFloor = rotatedContactFloor(r, {}, profile.gear),
      down = Math.max(0, gearFloor - surfaceElevation(r.x, r.z));
    const runwayY = a.height + a.slope * pos.z + a.surfaceOffset;
    const height = physicalMetres(r.y - runwayY - down),
      closing = -vy + a.slope * alongV;
    if (height < -0.03 || height > 35 || closing < -0.15 || closing > Math.min(5, along * 0.095))
      return false;
    const inside = entry === 0;
    if (!inside && (closing < 0.3 || height < entry * 0.012)) return false;
    // A projected touchdown must be on runway, not on the surrounding pad.
    const eta = closing > 0.15 ? height / closing : Infinity;
    const touchdown = eta * along;
    if (Number.isFinite(eta) && Math.abs(pos.x + sourceUnits(latV * eta)) > width) return false;
    if (!inside && (touchdown < entry + 2 || touchdown > remaining - 2)) return false;
    if (inside && (height > 3 || remaining < along * 6) && touchdown > remaining - 2) return false;
    const horizon = Math.min(6, Math.max(0, eta));
    // Reject actual off-pavement terrain/structure conflicts rather than masking
    // the original 35 m generic warning. Sample center and the wing footprint.
    const ch = Math.cos(r.heading),
      sh = Math.sin(r.heading),
      cp = Math.cos(r.pitch),
      sp = Math.sin(r.pitch),
      cr = Math.cos(r.roll),
      sr = Math.sin(r.roll);
    // Match the physics model's actual airframe points (including both wings,
    // landing gear, propeller and nose/tail). Each point has its own pavement
    // classification and clearance; a wing over grass is not a runway contact.
    const contacts =
      r.aircraft === "jet"
        ? [
            [0, -0.22, -6.25],
            [-5.95, 0.18, 1.12],
            [5.95, 0.18, 1.12],
            [0, 0.42, 5.9],
            ...profile.gear,
          ]
        : PROP_CONTACTS;
    const points = contacts.map(([u, v, w]) => {
      const dx = u * cr - v * sr,
        dy = u * sr + v * cr;
      const p = dy * cp - w * sp,
        longitudinal = dy * sp + w * cp;
      const wheel = profile.gear.some((g) => g[0] === u && g[1] === v && g[2] === w);
      return [
        sourceUnits(dx * ch - longitudinal * sh),
        sourceUnits(dx * sh + longitudinal * ch),
        sourceUnits(p),
        wheel,
      ];
    });
    const check = (dt) => {
      const x = r.x + sourceUnits(path.vx * dt),
        z = r.z + sourceUnits(path.vz * dt),
        h = r.y + sourceUnits(vy * dt);
      const q = localRunway(a, x, z);
      if (Math.abs(q.x) > width) return false;
      for (const [dx, dz, dy, wheel] of points) {
        const sx = x + dx,
          sz = z + dz,
          sample = localRunway(a, sx, sz);
        const terrain = Math.max(
          surfaceElevation(sx, sz),
          input.surfaceHeight?.(sx, sz) ?? -Infinity,
          input.obstacleTop?.(sx, sz) ?? -Infinity,
        );
        if (!Number.isFinite(terrain)) return false;
        const pavement =
          Math.abs(sample.x) <= a.runwayWidth / 2 && Math.abs(sample.z) <= a.runwayLength / 2;
        const runwayHeight = runwayElevation(a, sample.z) + a.surfaceOffset;
        const runway = pavement && terrain <= runwayHeight + 0.05;
        // Only modeled contact with the actual pavement is intentional; all other
        // surfaces and obstacles require positive clearance at this airframe point.
        if (
          (!runway && terrain + sourceUnits(0.5) > h + dy) ||
          (runway && !wheel && terrain > h + dy + sourceUnits(0.015))
        )
          return false;
      }
      return true;
    };
    if (r.y < contactFloor || !check(0)) return false;
    // Check the existing forward-warning samples as well as the finer path.
    const interval = Math.min(0.25, 8 / Math.hypot(path.vx, path.vz));
    for (let dt = interval; dt < horizon; dt += interval) if (!check(dt)) return false;
    for (const dt of [1.5, 3, 4.5, 6]) if (dt < horizon && !check(dt)) return false;
    if (!check(horizon)) return false;
    return true;
  }

  // An accepted touchdown captures the controls that were already held on approach.
  // Landing power/elevator are not a new takeoff request. A fresh increase in a
  // selected throttle target, an active throttle-axis advance, or released/reapplied
  // elevator re-arms the existing physical rotation criteria.
  function recordTouchdownControls(r, input) {
    const target = Number.isFinite(input.throttleSet) ? clamp(input.throttleSet, 0, 1) : r.throttle;
    r.touchdownControls = { target, pitchReleased: false, armed: false };
  }
  function rolloutTakeoffIntent(r, input) {
    if (r.phase !== "landed") return true;
    // Old landed saves have no live touchdown command to inherit.
    const c =
      r.touchdownControls ||
      (r.touchdownControls = { target: 0, pitchReleased: false, armed: false });
    const axis = clamp(Number(input.throttle) || 0, -1, 1),
      pitch = clamp(Number(input.pitch) || 0, -1, 1);
    if (Number.isFinite(input.throttleSet)) {
      const target = clamp(input.throttleSet, 0, 1);
      if (target > c.target + 1e-6) c.armed = true;
      c.target = Math.min(c.target, target);
    } else if (axis > 0.05) c.armed = true;
    if (pitch <= 0.05) c.pitchReleased = true;
    if (c.pitchReleased && pitch > 0.2) c.armed = true;
    return c.armed;
  }
  function stepGround(state, input, dt, model, geometry) {
    let departureIntent = rolloutTakeoffIntent(state, input),
      previousHeight = state.y,
      s = nearestAirfield(state.x, state.z),
      v = surfaceElevation(state.x, state.z),
      b = geometry.profile(state),
      V = forceSnapshot(state, input, model, v),
      X = Math.hypot(state.vx, state.vz),
      u = state.controlRudder || 0,
      x = (u * 0.42 * clamp(X / 1.7, 0, 1)) / (1 + X * 0.09);
    ((state.yawRate = damp(state.yawRate, x, 5, dt)),
      (state.heading = wrapAngle(state.heading + state.yawRate * dt)),
      (state.roll = damp(state.roll, 0, 5, dt)),
      (state.rollRate = 0));
    let d = onRunway(state.x, state.z, sourceUnits(1)),
      m = wheelStep(state, input, dt, model, V);
    ((state.x += sourceUnits(state.vx * dt)),
      (state.z += sourceUnits(state.vz * dt)),
      (state.dist += m * dt),
      (state.time += dt));
    let H = d && Math.abs(Math.sin(state.heading - s.heading)) < 0.2 && m > 12 && !state.brake,
      c = Math.sqrt(
        (2 * model.mass * GRAVITY) / Math.max(1, V.air.density * model.area * V.coef.clMax),
      ),
      A = H
        ? Math.max(0, state.controlPitch) * smoothFraction((V.tas / Math.max(1, c) - 0.66) / 0.38)
        : 0,
      M = model.fixedGear
        ? b.groundPitch - 0.08 * smoothFraction((V.tas / Math.max(1, c) - 0.55) / 0.45) + 0.08 * A
        : b.groundPitch + model.rotMax * A,
      Y = state.pitch;
    if (
      ((state.pitch = damp(state.pitch, M, 4.2, dt)),
      (state.pitchRate = (state.pitch - Y) / Math.max(dt, 1e-6)),
      (state.y = rotatedContactFloor(state, input, geometry.profile(state).gear)),
      !inAirfield(state.x, state.z, sourceUnits(4)) ||
        geometry.obstacleFloor(state, input) > state.y)
    ) {
      crashFullFlight(state, geometry);
      return;
    }
    state.phase !== "landed" &&
      (state.phase = m < 0.05 ? "parked" : m > 18 && d ? "takeoff" : "taxi");
    let p = forceSnapshot(state, input, model, surfaceElevation(state.x, state.z));
    (updateInstruments(state, p, !0),
      updateWarnings(state, p, model, geometry),
      (state.load = 1),
      (state.stall = !1));
    let T = Math.sqrt(
        (2 * model.mass * GRAVITY) / Math.max(1, p.air.density * model.area * p.coef.clMax),
      ),
      L = model.fixedGear ? Math.max(1.3 * T, geometry.profile(state).rotation * 0.8) : 1.15 * T;
    H &&
      departureIntent &&
      state.controlPitch > 0.1 &&
      p.tas >= L &&
      p.force[1] > model.mass * GRAVITY * (model.fixedGear ? 1.015 : 1.07) &&
      p.alpha < p.coef.stallAlpha &&
      state.gear > 0.95 &&
      ((state.phase = "airborne"),
      (state.departed = !0),
      (state.speed = state.tas),
      (state.vy =
        (dt > 0
          ? physicalMetres(state.y - previousHeight) / dt
          : runwayRate(state, state.vx, state.vz)) +
        Math.max(0, (p.force[1] / model.mass - GRAVITY) * dt)),
      (state.near = 0),
      (state.gamma = Math.atan2(state.vy, Math.max(1, m))),
      (state.vertical = state.vy));
  }
  // A bounded handling approximation. Preserve attached-flow trim, rudder
  // and nose-down recovery. JSBSim owns its own control derivatives.
  function separationResponse(model,coef) {
    if (model.airborneOnly) return 0;
    const depth=clamp(coef.postStall*26/(model.fixedGear?12:9),0,1);
    return depth*depth*(3-2*depth);
  }
  function stepAirborne(state, input, dt, model, geometry) {
    let s = surfaceForCollision(state, input, state.x, state.z),
      v = forceSnapshot(state, input, model, s),
      b = Math.max(14, v.tas),
      separation = separationResponse(model, v.coef),
      x = effectiveControl(state.controlPitch,input),
      Z = effectiveControl(state.controlRudder,input),
      d = v.q * model.area,
      n =
        d *
        model.span *
        (v.aileron.roll -
          (model.rollDamp * state.rollRate * model.span) / (2 * b) +
          0.022 * v.beta),
      P =
        d *
        model.chord *
        (model.pitchMoment * x -
          model.pitchStability * (v.alpha - state.trimAlpha) -
          (model.pitchDamp * state.pitchRate * model.chord) / (2 * b)),
      W =
        d *
        model.span *
        (model.yawMoment * Z + v.aileron.yaw +
          model.weathercock * v.beta -
          (model.yawDamp * state.yawRate * model.span) / (2 * b));
    if (separation > 0) state.wingSeparation = separation;
    else if (state.wingSeparation) delete state.wingSeparation;
    ((state.rollRate = clamp(state.rollRate + (n / model.ix) * dt, -2.25, 2.25)),
      (state.pitchRate = clamp(state.pitchRate + (P / model.iy) * dt, -1.5, 1.5)),
      (state.yawRate = clamp(state.yawRate + (W / model.iz) * dt, -1, 1)),
      integrateBodyAttitude(state, dt));
    let a = forceSnapshot(state, input, model, s).force;
    ((state.vx += (a[0] / model.mass) * dt),
      (state.vy += (a[1] / model.mass - GRAVITY) * dt),
      (state.vz += (a[2] / model.mass) * dt));
    let l = limitBoundaryPath({ x: state.x, z: state.z, vx: state.vx, vz: state.vz, dt: dt });
    ((state.boundaryLimited = l.limited),
      (state.time += dt),
      (state.dist += Math.hypot(l.vx, l.vz) * dt),
      (state.x += sourceUnits(l.vx * dt)),
      (state.z += sourceUnits(l.vz * dt)));
    let q = Math.max(0, model.maxAltitude - physicalMetres(state.y));
    if (state.vy > 0 && q < 250) {
      let A = clamp(q / 250, 0, 1);
      state.vy = Math.min(state.vy, Math.max(0, q / dt), state.vy * (0.94 + 0.06 * A));
    }
    state.y += sourceUnits(state.vy * dt);
    let m = forceSnapshot(state, input, model, surfaceForCollision(state, input, state.x, state.z));
    (updateInstruments(state, m),
      state.boundaryLimited && (state.groundSpeed = Math.hypot(l.vx, l.vz)),
      updateWarnings(state, m, model, geometry));
    let H = rotatedContactFloor(state, input, geometry.contacts(state));
    if (
      ((state.near = physicalMetres(Math.max(0, state.y - H))),
      state.forwardWarningAt === void 0 || state.time - state.forwardWarningAt >= 0.25)
    ) {
      ((state.forwardWarningAt = state.time), (state.forwardRisk = !1));
      for (let A of [1.5, 3, 4.5, 6])
        if (
          surfaceForCollision(
            state,
            input,
            state.x + sourceUnits(l.vx * A),
            state.z + sourceUnits(l.vz * A),
          ) >
          state.y + sourceUnits(state.vy * A - 35)
        ) {
          state.forwardRisk = !0;
          break;
        }
    }
    if (
      (!state.warning &&
        !(inAirfield(state.x, state.z) && state.vy > 0 && state.departed) &&
        ((state.near < 35 && state.vy < 0) || state.forwardRisk) &&
        !safeRunwayApproach(state, input, l, geometry.profile(state), true, H) &&
        (state.warning = "TERRAIN \xB7 CLIMB"),
      geometry.obstacleFloor(state, input) > state.y)
    ) {
      crashFullFlight(state, geometry);
      return;
    }
    if (state.y <= H) {
      let A = nearestAirfield(state.x, state.z),
        M = localRunway(A, state.x, state.z),
        Y = Math.cos(state.heading - A.heading) >= 0,
        p = wrapAngle(A.heading + (Y ? 0 : Math.PI)),
        T = wrapAngle(state.heading - p),
        L = wrapAngle(state.track - p),
        h = model.fixedGear ? 3 : 3.3;
      if (
        !(
          !model.airborneOnly &&
          state.gear > 0.95 &&
          onRunway(state.x, state.z, sourceUnits(1)) &&
          Math.abs(T) < 12 * DEG &&
          Math.abs(L) < 15 * DEG &&
          Math.abs(state.roll) < 9 * DEG &&
          closing(state, state.vx, state.vz, state.vy) >= -h &&
          closing(state, state.vx, state.vz, state.vy) <= 0.3 &&
          H <=
            rotatedContactFloor(state, input, geometry.profile(state).gear) + sourceUnits(0.015) &&
          Math.abs(state.pitch - geometry.profile(state).groundPitch) < 18 * DEG &&
          state.tas < 1.55 * state.stallSpeed
        )
      ) {
        (crashFullFlight(state, geometry), (state.y = Math.max(state.y, H)));
        return;
      }
      ((state.landingSample = Object.freeze({
        time: state.time,
        x: state.x,
        y: state.y,
        z: state.z,
        aircraft: state.aircraft,
        runway: A.id,
        runwayName: A.name,
        speed: state.groundSpeed,
        tas: state.tas,
        ias: state.ias,
        sinkRate: Math.max(0, -closing(state, state.vx, state.vz, state.vy)),
        vertical: state.vy,
        bank: state.roll,
        pitch: state.pitch,
        heading: state.heading,
        headingError: T,
        trackError: L,
        lateralOffset: physicalMetres(M.x),
        thresholdDistance: physicalMetres((A.threshold || A.runwayLength / 2) - (Y ? M.z : -M.z)),
        physicsMode: "full",
        flaps: state.flaps,
        gear: state.gear,
      })),
        recordTouchdownControls(state, input),
        (state.phase = "landed"),
        state.landings++,
        (state.throttle = 0),
        (state.vy = state.vertical = runwayRate(state, state.vx, state.vz)),
        (state.gamma = state.yawRate = state.rollRate = state.pitchRate = 0),
        (state.y = rotatedContactFloor(state, input, geometry.profile(state).gear)),
        (state.near = 0),
        (state.speed = state.groundSpeed),
        (state.warning = ""),
        (state.stall = !1),
        (state.load = 1));
    }
    let c = boundaryCue(state);
    ((state.boundaryWarning = c.warning || state.boundaryLimited),
      (state.boundaryDistance = c.distance),
      (state.boundarySeconds = c.seconds),
      state.boundaryWarning && !state.warning && (state.warning = "ATC \xB7 TURN TOWARD ISLANDS"),
      physicalMetres(state.y) > model.maxAltitude - 300 &&
        !state.warning &&
        (state.warning = "ATC \xB7 DESCEND"));
    for (let A = 0; A < BEACONS.length; A++) {
      let M = safeBeacon(BEACONS[A]);
      !state.discovered.includes(A) &&
        physicalMetres(Math.hypot(state.x - M.x, state.y - M.y, state.z - M.z)) < 190 &&
        state.discovered.push(A);
    }
  }
  function stepFullFlight(state, input, dt, geometry) {
    if (state.pause || state.phase === "boundary" || state.phase === "crashed") return state;
    if (!state.fullInitialized) throw Error("Full physics must initialize at new-flight spawn");
    ((input = input || {}), (dt = clamp(Number(dt) || 0, 0, 0.065)));
    let e = Math.max(1, Math.ceil(dt * 120)),
      s = dt / e,
      v = AIRCRAFT_MODELS[state.aircraft] || AIRCRAFT_MODELS.prop;
    for (let b = 0; b < e; b++) {
      let V = geometry.isGround(state);
      updateControls(state, input, s, v, V);
      V ? stepGround(state, input, s, v, geometry) : stepAirborne(state, input, s, v, geometry);
      if(v.power) {
        if(state.phase==="crashed")state.rpm=0;
        state.propPhase=((state.propPhase||0)+(state.rpm*Math.PI/30)*s)%(Math.PI*2);
      }
      if(state.phase === "crashed" || state.phase === "boundary")break;
    }
    return state;
  }
  return Object.freeze({
    models: AIRCRAFT_MODELS,
    initialize: initializeFullFlight,
    step: stepFullFlight,
    instruments: instrumentValues,
    atmosphere,
    forceSnapshot,
    aeroCoefficients,
    separationResponse,
    availableThrust,
    orientationBasis,
    rotatedContactFloor,
    runwayRate,
    tyreGrip,
    safeRunwayApproach,
    recordTouchdownControls,
    rolloutTakeoffIntent,
  });
}

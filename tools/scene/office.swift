// Draws the office of the first page: one floor without a roof, by day and by night, as a film that repeats without a seam.
// On a Mac: swiftc -O office.swift -o office, then ./office <day|night> signs <out.mp4 or out.png> [second]. Nothing else is needed.
import AVFoundation
import AppKit
import CoreText
import Metal
import SceneKit

let args = CommandLine.arguments
let night = args[1] == "night", signs = args[2], out = args[3], still = args.count > 4 ? Double(args[4])! : 0
let W = 1600, H = 1120, fps = 30, T = 12.0

// MARK: colours and materials
func rgb(_ h: Int, _ a: CGFloat = 1) -> NSColor {
  NSColor(srgbRed: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a)
}
let ground = night ? rgb(0x0E2430) : rgb(0xDCEDE8)
func mat(_ c: Any, rough: CGFloat = 0.75, metal: CGFloat = 0, glow: Any? = nil, power: CGFloat = 1, clear: CGFloat = 1) -> SCNMaterial {
  let m = SCNMaterial()
  m.lightingModel = .physicallyBased
  m.diffuse.contents = c
  m.roughness.contents = rough
  m.metalness.contents = metal
  if let g = glow { m.emission.contents = g; m.emission.intensity = power }
  if clear < 1 { m.transparency = clear; m.blendMode = .alpha; m.writesToDepthBuffer = false }
  m.diffuse.mipFilter = .linear; m.diffuse.maxAnisotropy = 8
  return m
}
func picture(_ n: String) -> NSImage { NSImage(contentsOfFile: "\(signs)/\(n).png")! }
let teak = mat(rgb(0xB9783F), rough: 0.55), teakDark = mat(rgb(0x7E4E2B), rough: 0.6), cream = mat(rgb(0xFBF3E4), rough: 0.8),
  white = mat(rgb(0xFDFBF6), rough: 0.7), pine = mat(rgb(0x0F5E48), rough: 0.6), pineDark = mat(rgb(0x0B3F31), rough: 0.7),
  steel = mat(rgb(0x4A5552), rough: 0.4, metal: 0.6), black = mat(rgb(0x1B2423), rough: 0.5), brass = mat(rgb(0xE0AE45), rough: 0.3, metal: 0.8),
  red = mat(rgb(0xC9362B), rough: 0.42), leaf = mat(rgb(0x3E8A5B), rough: 0.8), leafLight = mat(rgb(0x62AE78), rough: 0.8), clay = mat(rgb(0xC8714A), rough: 0.85),
  paper = mat(rgb(0xFFFBF0), rough: 0.9), glass = mat(rgb(0xBFE7DB), rough: 0.08, clear: night ? 0.16 : 0.26)

// MARK: shapes
let root = SCNNode()
@discardableResult func add(_ g: SCNGeometry, _ m: SCNMaterial, _ p: (Double, Double, Double), _ to: SCNNode? = nil) -> SCNNode {
  g.materials = [m]
  let n = SCNNode(geometry: g)
  n.position = SCNVector3(p.0, p.1, p.2)
  (to ?? root).addChildNode(n)
  return n
}
/// A block that stands on y, not one that hangs around its middle.
@discardableResult func box(_ w: Double, _ h: Double, _ l: Double, _ p: (Double, Double, Double), _ m: SCNMaterial, r: Double = 0.03, _ to: SCNNode? = nil) -> SCNNode {
  let g = SCNBox(width: w, height: h, length: l, chamferRadius: min(r, min(w, min(h, l)) / 2))
  g.chamferSegmentCount = 5
  return add(g, m, (p.0, p.1 + h / 2, p.2), to)
}
@discardableResult func ball(_ r: Double, _ p: (Double, Double, Double), _ m: SCNMaterial, _ to: SCNNode? = nil) -> SCNNode {
  let g = SCNSphere(radius: r); g.segmentCount = 40
  return add(g, m, p, to)
}
@discardableResult func rod(_ r: Double, _ h: Double, _ p: (Double, Double, Double), _ m: SCNMaterial, top: Double? = nil, _ to: SCNNode? = nil) -> SCNNode {
  let g = SCNCone(topRadius: top ?? r, bottomRadius: r, height: h); g.radialSegmentCount = 40
  return add(g, m, (p.0, p.1 + h / 2, p.2), to)
}
func limb(_ r: Double, _ m: SCNMaterial, _ to: SCNNode) -> SCNNode {
  let g = SCNCapsule(capRadius: r, height: 1); g.radialSegmentCount = 24
  return add(g, m, (0, 0, 0), to)
}
func stretch(_ n: SCNNode, _ a: simd_double3, _ b: simd_double3) {
  let d = b - a, len = simd_length(d), c = n.geometry as! SCNCapsule
  c.height = len + c.capRadius * 2
  n.simdPosition = simd_float3((a + b) / 2)
  n.simdOrientation = simd_quatf(from: simd_float3(0, 1, 0), to: simd_float3(d / len))
}
func group(_ p: (Double, Double, Double), turn: Double = 0, _ to: SCNNode? = nil) -> SCNNode {
  let n = SCNNode(); n.position = SCNVector3(p.0, p.1, p.2); n.eulerAngles.y = CGFloat(turn); (to ?? root).addChildNode(n); return n
}
var movers: [(Double) -> Void] = []

// MARK: the plot
box(13.1, 0.55, 12.9, (0, -0.55, 1.55), pine, r: 0.26)
let lawn = mat(rgb(night ? 0x2F6B4E : 0x86BF8E), rough: 0.95)
box(12.7, 0.06, 3.3, (0, 0, 6.05), lawn, r: 0.03)
// planks
let planks: NSImage = {
  let i = NSImage(size: NSSize(width: 1200, height: 900)); i.lockFocus()
  var s: UInt64 = 7
  func rnd() -> CGFloat { s = s &* 6364136223846793005 &+ 1442695040888963407; return CGFloat((s >> 33) % 1000) / 1000 }
  for row in 0..<18 {
    var x = -rnd() * 260
    while x < 1200 {
      let w = 200 + rnd() * 160, k = rnd()
      NSColor(srgbRed: 0.86 + k * 0.055, green: 0.70 + k * 0.065, blue: 0.51 + k * 0.07, alpha: 1).setFill()
      NSRect(x: x, y: CGFloat(row) * 50, width: w - 1.6, height: 48.4).fill(); x += w
    }
  }
  i.unlockFocus(); return i
}()
box(12.7, 0.08, 8.9, (0, 0, 0), mat(rgb(0xB98A5B), rough: 0.7), r: 0.02)
let boards = SCNPlane(width: 12.5, height: 8.7)
let floorNode = add(boards, mat(planks, rough: 0.55), (0, 0.084, 0)); floorNode.eulerAngles.x = -.pi / 2
func rug(_ w: Double, _ l: Double, _ x: Double, _ z: Double, _ c: Int) {
  box(w, 0.03, l, (x, 0.085, z), mat(rgb(c), rough: 1), r: 0.015)
  box(w - 0.24, 0.032, l - 0.24, (x, 0.087, z), mat(rgb(c).blended(withFraction: 0.14, of: .white)!, rough: 1), r: 0.015)
}
rug(4.1, 4.3, -0.95, -1.35, 0x9CCFBB); rug(4.1, 4.3, 3.45, -1.35, 0xE3C48A); rug(3.1, 2.2, 0.9, 2.95, 0xDDB7A0)

// MARK: walls
let high = 2.7
let wallPaint = mat(rgb(0xF6ECD9), rough: 0.9), wallPine = mat(rgb(0x2C7A62), rough: 0.85)
box(0.22, high, 8.9, (-6.24, 0.05, 0), wallPaint, r: 0.02)
box(12.7, high, 0.22, (0, 0.05, -4.34), wallPaint, r: 0.02)
box(0.06, 0.95, 8.6, (-6.12, 0.06, 0.05), wallPine, r: 0.01); box(12.3, 0.95, 0.06, (0.1, 0.06, -4.21), wallPine, r: 0.01)
box(0.1, 0.06, 8.6, (-6.1, 1.0, 0.05), teak, r: 0.01); box(12.3, 0.06, 0.1, (0.1, 1.0, -4.19), teak, r: 0.01)
box(0.34, 0.1, 9.05, (-6.24, high + 0.05, 0), teak, r: 0.03); box(12.85, 0.1, 0.34, (0, high + 0.05, -4.34), teak, r: 0.03)
// windows in both walls
let sky = night ? rgb(0x26436B) : rgb(0xBFE3F2)
func window(_ w: Double, _ p: (Double, Double, Double), turn: Double) {
  let g = group(p, turn: turn)
  box(w, 1.14, 0.06, (0, 0, 0.0), teak, r: 0.02, g)
  add(SCNPlane(width: w - 0.14, height: 1.0), mat(sky, rough: 0.1, glow: sky, power: night ? 0.55 : 0.45), (0, 0.57, 0.034), g)
  box(0.045, 1.0, 0.05, (0, 0.07, 0.03), teak, r: 0.01, g); box(w - 0.1, 0.04, 0.05, (0, 0.6, 0.03), teak, r: 0.01, g)
  box(w + 0.16, 0.05, 0.16, (0, -0.05, 0.07), white, r: 0.02, g)
}
for x in [0.75, 2.6, 4.45] { window(1.35, (x, 1.3, -4.2), turn: 0) }
for z in [0.6, 2.4] { window(1.3, (-6.1, 1.3, z), turn: .pi / 2) }
// the name on the wall
let board = group((-1.75, 1.42, -4.16))
box(2.3, 0.72, 0.09, (0, 0, 0), teakDark, r: 0.05, board)
add(SCNPlane(width: 2.16, height: 0.54), mat(picture("sign"), rough: 0.6, glow: picture("sign"), power: night ? 0.55 : 0.12), (0, 0.36, 0.05), board)
// low walls in front, open at the gate
let gateX = -1.9, gateHalf = 0.72
func low(_ a: Double, _ b: Double) { box(b - a, 0.5, 0.2, ((a + b) / 2, 0.05, 4.34), wallPaint, r: 0.02); box(b - a + 0.04, 0.07, 0.3, ((a + b) / 2, 0.55, 4.34), teak, r: 0.03) }
low(-6.35, gateX - gateHalf); low(gateX + gateHalf, 6.35)
box(0.2, 0.5, 8.9, (6.24, 0.05, 0), wallPaint, r: 0.02); box(0.3, 0.07, 9.0, (6.24, 0.55, 0), teak, r: 0.03)

// MARK: people
let skins = [0xC68A5E, 0xA66B43, 0x8A5433, 0xD6A077].map { mat(rgb($0), rough: 0.7) }
let hairs = [0x1E1512, 0x2B1B14, 0x161214].map { mat(rgb($0), rough: 0.55) }
let trousers = mat(rgb(0x33433F), rough: 0.9), shoe = mat(rgb(0x231C19), rough: 0.5)
enum Work { case type, talk, sit }
/// Somebody on a chair, looking along +z.
func person(_ at: SCNNode, _ k: Int, _ cloth: Int, long: Bool, _ work: Work, sofa: Bool = false) {
  let skin = skins[k % 4], hair = hairs[k % 3], c = mat(rgb(cloth), rough: 0.9), up = sofa ? -0.06 : 0.0
  let body = group((0, up, 0), at)
  let trunk = SCNCapsule(capRadius: 0.21, height: 0.74); trunk.radialSegmentCount = 36
  let t = add(trunk, c, (0, 0.92, 0), body); t.scale = SCNVector3(1.12, 1, 0.78)
  let head = group((0, 1.5, 0.02), body)
  rod(0.075, 0.2, (0, 1.2, 0.0), skin, body)
  ball(0.215, (0, 0, 0), skin, head).scale = SCNVector3(0.95, 1.06, 0.97)
  let cap = ball(0.236, (0, 0.05, -0.048), hair, head); cap.scale = SCNVector3(0.98, 0.98, 0.95)
  if long {
    let back = SCNCapsule(capRadius: 0.17, height: 0.62); add(back, hair, (0, -0.13, -0.1), head).scale = SCNVector3(1.18, 1, 0.62)
    for s in [-1.0, 1.0] { let l = SCNCapsule(capRadius: 0.075, height: 0.44); add(l, hair, (s * 0.185, -0.08, 0.0), head).scale = SCNVector3(0.8, 1, 1.25) }
  } else { ball(0.14, (0.04, 0.17, 0.06), hair, head).scale = SCNVector3(1.25, 0.6, 1); ball(0.05, (0.205, -0.01, 0.0), skin, head); ball(0.05, (-0.205, -0.01, 0.0), skin, head) }
  for s in [-1.0, 1.0] { ball(0.024, (s * 0.074, 0.005, 0.193), shoe, head) }
  ball(0.03, (0, -0.045, 0.212), skin, head)
  let smile = SCNTorus(ringRadius: 0.05, pipeRadius: 0.009); let sm = add(smile, mat(rgb(0x7A3B2C)), (0, -0.075, 0.185), head); sm.eulerAngles.x = 1.35; sm.scale = SCNVector3(1, 1, 0.55)
  for s in [-1.0, 1.0] {
    let a = limb(0.092, trousers, body), b = limb(0.075, trousers, body)
    stretch(a, simd_double3(s * 0.12, 0.62, 0.02), simd_double3(s * 0.14, 0.62, 0.46)); stretch(b, simd_double3(s * 0.14, 0.6, 0.48), simd_double3(s * 0.14, 0.18 - up, 0.46))
    let f = SCNCapsule(capRadius: 0.07, height: 0.26); let fn = add(f, shoe, (s * 0.14, 0.13 - up, 0.53), body); fn.eulerAngles.x = .pi / 2
  }
  var arms: [(SCNNode, SCNNode, SCNNode, Double)] = []
  for s in [-1.0, 1.0] { arms.append((limb(0.072, c, body), limb(0.06, c, body), ball(0.07, (0, 0, 0), skin, body), s)) }
  let n = Double(k)
  movers.append { time in
    let w = 2 * Double.pi * time / T
    head.eulerAngles.y = CGFloat(0.20 * sin(w * 2 + n * 1.7) + 0.08 * sin(w * 5 + n)); head.eulerAngles.x = CGFloat((work == .type ? 0.10 : 0.0) + 0.045 * sin(w * 3 + n * 2.1))
    body.position.y = CGFloat(up + 0.007 * sin(w * 4 + n))
    for (i, a) in arms.enumerated() {
      let s = a.3, shoulder = simd_double3(s * 0.235, 1.1, 0.0)
      var elbow = simd_double3(s * 0.31, 0.86, 0.13), hand = simd_double3(s * 0.13, 0.86, 0.46)
      switch work {
      case .type:
        let busy = max(0, sin(w * 3 + n * 1.3)) > 0.12 ? 1.0 : 0.15
        hand.y += 0.03 * busy * abs(sin(w * 24 + Double(i) * 1.57 + n)); hand.x += 0.022 * busy * sin(w * 12 + n + Double(i))
      case .talk:
        if i == 1 { elbow = simd_double3(0.36, 0.95, 0.12); hand = simd_double3(0.27 + 0.05 * sin(w * 5), 1.2 + 0.07 * sin(w * 7 + 1), 0.32) }
      case .sit: hand = simd_double3(s * 0.1, 0.72, 0.36); elbow = simd_double3(s * 0.3, 0.8, 0.1)
      }
      stretch(a.0, shoulder, elbow); stretch(a.1, elbow, hand); a.2.simdPosition = simd_float3(hand)
    }
  }
}
func chair(_ at: SCNNode, _ c: SCNMaterial) {
  box(0.56, 0.1, 0.54, (0, 0.47, 0), c, r: 0.05, at); let b = box(0.54, 0.66, 0.1, (0, 0.62, -0.29), c, r: 0.05, at); b.eulerAngles.x = -0.08
  rod(0.035, 0.32, (0, 0.17, 0), steel, at)
  for i in 0..<5 { let a = Double(i) * 2 * .pi / 5; let l = box(0.05, 0.05, 0.3, (sin(a) * 0.15, 0.12, cos(a) * 0.15), black, r: 0.02, at); l.eulerAngles.y = CGFloat(a); ball(0.04, (sin(a) * 0.29, 0.12, cos(a) * 0.29), black, at) }
}
func plant(_ x: Double, _ z: Double, _ s: Double = 1, y: Double = 0.08) {
  let g = group((x, y, z)); g.scale = SCNVector3(s, s, s)
  rod(0.17, 0.36, (0, 0, 0), clay, top: 0.23, g); rod(0.2, 0.02, (0, 0.345, 0), teakDark, g)
  let crown = group((0, 0.36, 0), g)
  for i in 0..<13 {
    let a = Double(i) * 2.399, lean = 0.28 + 0.5 * Double(i % 4) / 4, l = 0.62 + 0.18 * Double(i % 3)
    let p = group((0, 0, 0), turn: a, crown); let q = group((0, 0, 0), p); q.eulerAngles.x = CGFloat(lean)
    let b = ball(0.5, (0, l / 2, 0), i % 2 == 0 ? leaf : leafLight, q); b.scale = SCNVector3(0.2, l, 0.06)
  }
  movers.append { t in crown.eulerAngles.z = CGFloat(0.025 * sin(2 * .pi * t / T * 2 + x)) }
}
func tree(_ x: Double, _ z: Double, _ s: Double) {
  let g = group((x, 0.05, z)); g.scale = SCNVector3(s, s, s)
  rod(0.09, 0.9, (0, 0, 0), teakDark, top: 0.06, g)
  let crown = group((0, 0.8, 0), g)
  for (i, p) in [(0.0, 0.42, 0.0, 0.5), (0.34, 0.2, 0.1, 0.36), (-0.32, 0.24, 0.12, 0.38), (0.05, 0.16, -0.34, 0.36), (0.06, 0.14, 0.34, 0.34), (0.1, 0.82, 0.02, 0.33)].enumerated() {
    ball(p.3, (p.0, p.1, p.2), i % 2 == 0 ? leaf : leafLight, crown)
  }
  movers.append { t in crown.eulerAngles.z = CGFloat(0.02 * sin(2 * .pi * t / T * 2 + x * 2)); crown.eulerAngles.x = CGFloat(0.015 * sin(2 * .pi * t / T * 3 + z)) }
}

// MARK: desks
let glowOf = SCNNode()
var screens: [String: SCNMaterial] = [:]
let chatPic = picture(night ? "chatn" : "chat")
func lamp(_ p: (Double, Double, Double), _ to: SCNNode) {
  rod(0.09, 0.03, p, brass, to); rod(0.014, 0.42, (p.0, p.1, p.2), brass, to)
  let s = rod(0.15, 0.15, (p.0, p.1 + 0.38, p.2), mat(rgb(0x14664E), rough: 0.5, glow: rgb(0x14664E), power: night ? 0.35 : 0), top: 0.07, to); _ = s
  add(SCNSphere(radius: 0.055), mat(rgb(0xFFF2CC), glow: rgb(0xFFE2A0), power: night ? 2.6 : 0.8), (p.0, p.1 + 0.39, p.2), to)
}
/// One seat: whoever sits here looks along +z of the group.
func seat(_ name: String, _ x: Double, _ z: Double, turn: Double, k: Int, cloth: Int, long: Bool, away: Bool = false, chairColour: Int = 0x2F6A58) {
  let g = group((x, 0.09, z), turn: turn)
  let c = group((0, 0, away ? -0.18 : 0), turn: away ? 0.5 : 0, g); chair(c, mat(rgb(chairColour), rough: 0.9))
  if !away { person(g, k, cloth, long: long, .type) }
  // half of the table belongs to this seat
  box(1.78, 0.07, 0.82, (0, 0.74, 0.8), teak, r: 0.03, g)
  for s in [-1.0, 1.0] { box(0.07, 0.72, 0.66, (s * 0.8, 0.02, 0.82), white, r: 0.02, g) }
  box(0.5, 0.025, 0.17, (0, 0.812, 0.55), black, r: 0.01, g)
  let m = group((0, 0.81, 0.98), g)
  rod(0.13, 0.02, (0, 0, 0), steel, m); rod(0.025, 0.2, (0, 0, 0), steel, m)
  box(0.94, 0.58, 0.05, (0, 0.17, 0.02), black, r: 0.025, m)
  let s = mat(chatPic, rough: 0.3, glow: chatPic, power: away ? 0.0 : (night ? 1.15 : 0.7)); if away { s.diffuse.contents = rgb(0x2A3634) }
  let scr = add(SCNPlane(width: 0.88, height: 0.52), s, (0, 0.46, -0.008), m); scr.eulerAngles.y = .pi
  screens[name] = s
  for i in 0..<(2 + k % 3) { box(0.3, 0.022, 0.22, (-0.66 + 0.01 * Double(i % 2), 0.812 + 0.023 * Double(i), 0.62), paper, r: 0.004, g) }
  rod(0.045, 0.1, (0.52, 0.81, 0.5), k % 2 == 0 ? red : cream, g)
  if k % 2 == 0 { lamp((0.72, 0.81, 0.92), g) }
}
let row: [(String, Double, Double, Int, Int, Bool, Bool)] = [
  ("a", -0.95, -2.35, 0, 0x2F8A6C, true, false), ("b", -0.95, -0.4, 1, 0x4A7FA8, false, false),
  ("e", 3.45, -2.35, 4, 0x7E5C9A, true, false), ("f", 3.45, -0.4, 5, 0xE0A23A, false, false),
]
for s in row { seat(s.0, s.1 - 1.24, s.2, turn: .pi / 2, k: s.3, cloth: s.4, long: s.5, away: s.6) }
let across: [(String, Double, Double, Int, Int, Bool, Bool)] = [
  ("c", -0.95, -2.35, 2, 0xC96A4B, false, false), ("d", -0.95, -0.4, 3, 0x3F6FA0, true, false),
  ("g", 3.45, -2.35, 6, 0x3B9478, false, true), ("h", 3.45, -0.4, 7, 0xB8506B, true, false),
]
for s in across { seat(s.0, s.1 + 1.24, s.2, turn: -.pi / 2, k: s.3, cloth: s.4, long: s.5, away: s.6) }

// MARK: the server, behind glass
let rack = group((-5.1, 0.09, -3.15))
rug(2.2, 2.1, -4.95, -3.1, 0xB9D5CF)
var lights: [(SCNMaterial, Double)] = []
for i in 0..<2 {
  let x = -0.42 + Double(i) * 0.88
  box(0.78, 1.95, 0.7, (x, 0, 0), black, r: 0.04, rack)
  for r in 0..<9 {
    box(0.66, 0.15, 0.03, (x, 0.16 + Double(r) * 0.19, 0.35), steel, r: 0.01, rack)
    for l in 0..<4 {
      let m = mat(rgb(0x6FE0AE), glow: rgb(l == 3 && r % 3 == 0 ? 0xFFC45A : 0x52E3A4), power: 1)
      add(SCNBox(width: 0.05, height: 0.035, length: 0.02, chamferRadius: 0.008), m, (x - 0.25 + Double(l) * 0.09, 0.235 + Double(r) * 0.19, 0.37), rack); lights.append((m, Double(r) * 0.6 + Double(l) * 1.9 + Double(i)))
    }
  }
}
for (w, l, x, z) in [(2.35, 0.05, -4.95, -2.02), (0.05, 2.2, -3.78, -3.1)] { box(w, 1.75, l, (x, 0.09, z), glass, r: 0.01); box(w + 0.03, 0.06, l + 0.03, (x, 1.84, z), pine, r: 0.02) }
rod(0.035, 1.8, (-3.78, 0.09, -2.02), pine)

// MARK: the front desk, the sofa, the manager
let desk = group((-4.45, 0.09, 2.35), turn: .pi / 2)
chair(desk, mat(rgb(0x2F6A58), rough: 0.9)); person(desk, 8, 0x1F7A5E, long: true, .talk)
box(2.1, 0.92, 0.5, (0, 0, 0.86), pine, r: 0.06, desk); box(2.26, 0.07, 0.66, (0, 0.92, 0.86), teak, r: 0.03, desk)
for i in 0..<6 { box(0.03, 0.78, 0.03, (-0.85 + Double(i) * 0.34, 0.06, 1.12), teak, r: 0.01, desk) }
rod(0.09, 0.02, (0.75, 0.99, 0.86), brass, desk); ball(0.075, (0.75, 1.03, 0.86), brass, desk)
plant(-5.65, 3.85, 1.05); plant(5.75, -3.8, 1.15); plant(5.75, 3.85, 0.95); plant(-3.3, -3.85, 0.9)
let sofa = group((0.55, 0.09, 2.45), turn: 0)
let cushion = mat(rgb(0xE8A33A), rough: 0.95)
box(2.1, 0.36, 0.85, (0, 0.06, 0), cushion, r: 0.12, sofa); box(2.1, 0.62, 0.24, (0, 0.3, -0.36), cushion, r: 0.11, sofa)
for s in [-1.0, 1.0] { box(0.24, 0.52, 0.85, (s * 0.98, 0.06, 0), cushion, r: 0.1, sofa) }
person(group((-0.35, -0.12, 0.06), sofa), 9, 0x5B77B8, long: false, .sit, sofa: true)
rod(0.42, 0.05, (1.1, 0.42, 3.55), teak); rod(0.04, 0.36, (1.1, 0.08, 3.55), steel); box(0.3, 0.03, 0.22, (1.05, 0.47, 3.55), mat(rgb(0x2E9C78)), r: 0.005)
let boss = group((4.55, 0.09, 2.0), turn: 0)
chair(boss, mat(rgb(0x8E4B32), rough: 0.7)); person(boss, 10, 0x6A4C8C, long: true, .type)
box(2.0, 0.07, 0.85, (0, 0.74, 0.8), teakDark, r: 0.03, boss); for s in [-1.0, 1.0] { box(0.5, 0.72, 0.7, (s * 0.7, 0.02, 0.8), teakDark, r: 0.02, boss) }
box(0.5, 0.025, 0.17, (0, 0.812, 0.55), black, r: 0.01, boss)
let lap = group((0, 0.82, 0.92), boss); box(0.7, 0.44, 0.03, (0, 0, 0), steel, r: 0.02, lap)
lamp((-0.75, 0.81, 0.9), boss)
// her screen on a stand: the shield
let stand = group((5.45, 0.09, 0.95), turn: -0.55)
for s in [-1.0, 1.0] { rod(0.03, 1.0, (s * 0.35, 0, 0), steel, stand) }
box(1.34, 0.86, 0.07, (0, 0.95, 0), black, r: 0.04, stand)
let shieldPic = picture("shield"), shield = mat(shieldPic, rough: 0.4, glow: shieldPic, power: night ? 1.1 : 0.6)
add(SCNPlane(width: 1.24, height: 0.76), shield, (0, 1.38, 0.04), stand)

// MARK: outside: path, letterbox, gate, trees
let stone = mat(rgb(night ? 0x6E8581 : 0xE9E1D0), rough: 0.95)
for i in 0..<4 { box(1.35, 0.05, 0.62, (gateX, 0.045, 4.95 + Double(i) * 0.74), stone, r: 0.05) }
for i in 0..<3 { box(0.62, 0.05, 1.0, (gateX - 1.05 - Double(i) * 0.74, 0.045, 6.2), stone, r: 0.05) }
tree(5.6, 6.6, 1.35); tree(3.9, 7.1, 1.05); tree(-5.6, 7.05, 1.15); tree(2.0, 6.7, 0.9)
for (x, z) in [(0.0, 4.95), (0.75, 5.0), (1.5, 4.95), (2.3, 5.0), (3.1, 4.95), (3.9, 5.0), (4.7, 4.95), (5.5, 5.0)] { ball(0.34, (x, 0.16, z), Int(x * 4) % 2 == 0 ? leaf : leafLight).scale = SCNVector3(1.15, 0.8, 0.8) }
let postX = -4.35, postZ = 6.15
let post = group((postX, 0.05, postZ))
rod(0.46, 0.14, (0, 0, 0), black, post); rod(0.38, 1.35, (0, 0.12, 0), red, post)
rod(0.45, 0.1, (0, 1.44, 0), red, post); let dome = ball(0.42, (0, 1.53, 0), red, post); dome.scale = SCNVector3(1, 0.5, 1)
let front = group((0, 0, 0), turn: .pi / 4, post)
box(0.44, 0.07, 0.06, (0, 1.2, 0.36), black, r: 0.02, front)
let lockGlow = mat(rgb(0xF0BE52), rough: 0.3, metal: 0.4, glow: rgb(0xFFC14A), power: 0.2)
box(0.34, 0.3, 0.09, (0, 0.62, 0.37), lockGlow, r: 0.05, front)
let shackle = SCNTorus(ringRadius: 0.1, pipeRadius: 0.028); let sh = add(shackle, lockGlow, (0, 0.93, 0.4), front); sh.eulerAngles.x = .pi / 2; sh.scale = SCNVector3(1, 1, 1.15)
box(0.05, 0.12, 0.03, (0, 0.71, 0.41), black, r: 0.02, front)
// the gate: a light runs around it, green for letters, red for strangers
let gateLight = mat(rgb(0x7FE3BE), glow: rgb(0x4FE0AE), power: 1)
for s in [-1.0, 1.0] { box(0.2, 2.15, 0.34, (gateX + s * gateHalf, 0.05, 4.34), pine, r: 0.04); box(0.05, 1.95, 0.03, (gateX + s * (gateHalf - 0.09), 0.1, 4.52), gateLight, r: 0.01) }
box(gateHalf * 2 + 0.36, 0.26, 0.4, (gateX, 2.18, 4.34), pine, r: 0.06); box(gateHalf * 2 - 0.1, 0.04, 0.03, (gateX, 2.13, 4.52), gateLight, r: 0.01)
let veil = mat(rgb(0x59E0B0), rough: 0.2, glow: rgb(0x4FE0AE), power: 0.5, clear: 0.16)
add(SCNPlane(width: gateHalf * 2 - 0.2, height: 2.0), veil, (gateX, 1.1, 4.34))

// MARK: camera, and places on the picture
let scene = SCNScene(); scene.rootNode.addChildNode(root); scene.background.contents = ground
let camera = SCNCamera(); camera.usesOrthographicProjection = true; camera.orthographicScale = 7.25; camera.zNear = 1; camera.zFar = 90
let tilt = 33.0 * .pi / 180, spin = Double.pi / 4
let ahead = simd_double3(-cos(tilt) * sin(spin), -sin(tilt), -cos(tilt) * cos(spin)), rightward = simd_double3(cos(spin), 0, -sin(spin)), upward = simd_cross(rightward, ahead)
let middle = simd_double3(0, 0.55, 1.45) + rightward * -0.55 + upward * 0.35
let eye = SCNNode(); eye.camera = camera; eye.simdPosition = simd_float3(middle - ahead * 40); eye.eulerAngles = SCNVector3(-tilt, spin, 0); scene.rootNode.addChildNode(eye)
if night { camera.wantsHDR = true; camera.bloomIntensity = 0.55; camera.bloomThreshold = 0.95; camera.bloomBlurRadius = 18; camera.wantsExposureAdaptation = false; camera.exposureOffset = 0 } else { camera.wantsHDR = true; camera.bloomIntensity = 0.15; camera.bloomThreshold = 1; camera.wantsExposureAdaptation = false }
camera.screenSpaceAmbientOcclusionIntensity = CGFloat(Double(ProcessInfo.processInfo.environment["AO"] ?? "0")!); camera.screenSpaceAmbientOcclusionRadius = 0.5; camera.screenSpaceAmbientOcclusionBias = 0.02; camera.screenSpaceAmbientOcclusionNormalThreshold = 0.3
/// A point by its place on the picture (in metres right and up of the middle), as far in front of everything as wanted.
func onScreen(_ x: Double, _ y: Double, near: Double = 14) -> simd_double3 { middle + rightward * x + upward * y - ahead * near }
let facing = simd_quatf(angle: Float(spin), axis: simd_float3(0, 1, 0)) * simd_quatf(angle: Float(-tilt), axis: simd_float3(1, 0, 0))

// MARK: the seven channels
let ways = ["whatsapp", "call", "sms", "email", "webchat", "video", "walkin"]
let tilePlaces: [(Double, Double)] = [(-8.35, 0.1), (-7.65, 1.55), (-6.6, 2.75), (-5.2, 3.65), (-3.6, 4.35), (-8.5, -1.45), (-7.75, -2.95)]
var tiles: [SCNNode] = []
var tileAt: [simd_double3] = []
for (i, w) in ways.enumerated() {
  let p = onScreen(tilePlaces[i].0, tilePlaces[i].1), n = SCNNode(); n.simdPosition = simd_float3(p); n.simdOrientation = facing; root.addChildNode(n)
  let pic = picture("i-\(w)"), edge = mat(pic, rough: 0.6, glow: pic, power: night ? 0.85 : 0.0)
  let g = SCNBox(width: 0.98, height: 0.98, length: 0.26, chamferRadius: 0.13); g.chamferSegmentCount = 8
  let side = mat(rgb([0xBFE6CD, 0xB6E2E6, 0xC5D9F6, 0xD6CAF5, 0xFFD3B5, 0xF6C6D4, 0xE8DDB4][i]), rough: 0.6, glow: rgb([0xBFE6CD, 0xB6E2E6, 0xC5D9F6, 0xD6CAF5, 0xFFD3B5, 0xF6C6D4, 0xE8DDB4][i]), power: night ? 0.6 : 0.05)
  g.materials = [edge, side, side, side, side, side]; let b = SCNNode(geometry: g); n.addChildNode(b); tiles.append(n); tileAt.append(p)
}

// MARK: letters
func smooth(_ x: Double) -> Double { let t = min(1, max(0, x)); return t * t * t * (t * (t * 6 - 15) + 10) }
func pulse(_ t: Double, _ a: Double, _ b: Double, _ edge: Double = 0.18) -> Double { smooth((t - a) / edge) * (1 - smooth((t - b + edge) / edge)) }
func arc(_ a: simd_double3, _ b: simd_double3, _ lift: Double, _ u: Double) -> simd_double3 { a + (b - a) * u + simd_double3(0, lift * 4 * u * (1 - u), 0) }
func envelope(_ pic: String, sealed: Bool) -> (SCNNode, SCNNode?) {
  let n = SCNNode(); root.addChildNode(n); let i = picture(pic)
  let g = SCNBox(width: 0.74, height: 0.51, length: 0.09, chamferRadius: 0.035); let f = mat(i, rough: 0.7, glow: i, power: night ? 0.38 : 0.12), s = mat(rgb(pic == "reply" ? 0x178A65 : 0xF1E2C6), glow: rgb(pic == "reply" ? 0x178A65 : 0xF1E2C6), power: 0.2)
  g.materials = [f, s, f, s, s, s]; n.addChildNode(SCNNode(geometry: g)); n.simdOrientation = facing; n.isHidden = true
  var seal: SCNNode? = nil
  if sealed {
    let q = SCNNode(); n.addChildNode(q); let c = SCNCylinder(radius: 0.155, height: 0.05); c.radialSegmentCount = 40; let d = add(c, mat(rgb(0xF2B23C), rough: 0.35, metal: 0.3, glow: rgb(0xFFB92E), power: 0.5), (0, -0.02, 0.06), q); d.eulerAngles.x = .pi / 2
    box(0.12, 0.09, 0.03, (0, -0.075, 0.1), black, r: 0.015, q); let k = add(SCNTorus(ringRadius: 0.038, pipeRadius: 0.012), black, (0, 0.022, 0.1), q); k.eulerAngles.x = .pi / 2; seal = q
  }
  return (n, seal)
}
func dots(_ c: Int) -> [SCNNode] { (0..<9).map { i in let n = SCNNode(geometry: SCNSphere(radius: 0.055)); n.geometry!.materials = [mat(rgb(c), glow: rgb(c), power: night ? 1.4 : 0.7)]; n.isHidden = true; root.addChildNode(n); return n } }
func seatHead(_ s: String) -> simd_double3 {
  if let a = row.first(where: { $0.0 == s }) { return simd_double3(a.1 - 1.24, 0, a.2) }
  let a = across.first(where: { $0.0 == s })!; return simd_double3(a.1 + 1.24, 0, a.2)
}
let slot = simd_double3(postX + 0.36, 1.27, postZ + 0.36), gate = simd_double3(gateX, 1.15, 4.34), rackTop = simd_double3(-4.6, 1.55, -2.65)
var serverBusy: [(Double) -> Double] = [], gateGreen: [(Double) -> Double] = [], postHit: [(Double) -> Double] = [], tileHit: [[(Double) -> Double]] = Array(repeating: [], count: 7)
/// A letter: channel, letterbox, lock, gate, server, desk. The answer goes the way back through the air.
func journey(_ way: Int, _ who: String, start: Double) {
  let (open, _) = envelope("letter", sealed: false), (shut, _) = envelope("letter", sealed: true), (back, _) = envelope("reply", sealed: false), trail = dots(0xF2A93B), trail2 = dots(0x3CC795)
  let from = tileAt[way], head = seatHead(who), desk = head + simd_double3(0, 1.75, 0)
  let bubble = SCNNode(); bubble.simdOrientation = facing; root.addChildNode(bubble)
  let pic = picture("check"), g = SCNBox(width: 0.8, height: 0.6, length: 0.12, chamferRadius: 0.06), f = mat(pic, rough: 0.6, glow: pic, power: night ? 0.3 : 0.12), s = mat(rgb(0xFFFFFF), glow: rgb(0xFFFFFF), power: 0.12); g.materials = [f, s, s, s, s, s]; bubble.addChildNode(SCNNode(geometry: g))
  let tip = add(SCNCone(topRadius: 0.09, bottomRadius: 0, height: 0.18), s, (0, -0.36, 0), bubble); _ = tip
  let bubbleAt = head + simd_double3(0, 2.45, 0)
  func local(_ t: Double) -> Double { let x = (t - start).truncatingRemainder(dividingBy: T); return x < 0 ? x + T : x }
  func way1(_ u: Double) -> simd_double3 { let s = slot - ahead * 1.5; return arc(from, s, 1.1, smooth((u - 0.35) / 1.45)) }
  func way2(_ u: Double) -> simd_double3 {
    if u < 3.15 { return arc(slot, gate, 0.75, smooth((u - 2.3) / 0.85)) }
    return arc(gate, rackTop, 0.9, smooth((u - 3.15) / 1.05))
  }
  func way3(_ u: Double) -> simd_double3 { arc(rackTop, desk, 1.3, smooth((u - 4.75) / 1.15)) }
  func way4(_ u: Double) -> simd_double3 { arc(bubbleAt - ahead * 2, from, 1.7, smooth((u - 7.5) / 1.75)) }
  serverBusy.append { t in pulse(local(t), 4.1, 5.0) }; gateGreen.append { t in pulse(local(t), 2.8, 3.5) }; postHit.append { t in pulse(local(t), 1.72, 2.45, 0.14) }
  tileHit[way].append { t in pulse(local(t), 0.0, 0.6, 0.22) }; tileHit[way].append { t in pulse(local(t), 9.1, 9.8, 0.2) }
  let screen = screens[who]!, dim = screen.emission.intensity
  movers.append { t in
    let u = local(t)
    open.isHidden = !(u > 0.3 && u < 1.86); shut.isHidden = !((u > 2.3 && u < 4.2) || (u > 4.75 && u < 5.95)); back.isHidden = !(u > 7.5 && u < 9.3)
    if !open.isHidden { open.simdPosition = simd_float3(way1(u)); let k = smooth((u - 0.3) / 0.3) * (1 - 0.55 * smooth((u - 1.5) / 0.35)); open.simdScale = simd_float3(repeating: Float(max(0.01, k))) }
    if !shut.isHidden { shut.simdPosition = simd_float3(u < 4.4 ? way2(u) : way3(u)); let k = u < 4.4 ? smooth((u - 2.3) / 0.25) * (1 - 0.7 * smooth((u - 3.95) / 0.25)) : smooth((u - 4.75) / 0.25) * (1 - 0.7 * smooth((u - 5.65) / 0.3)); shut.simdScale = simd_float3(repeating: Float(max(0.01, k))) }
    if !back.isHidden { back.simdPosition = simd_float3(way4(u)); let k = smooth((u - 7.5) / 0.3) * (1 - 0.6 * smooth((u - 9.0) / 0.3)); back.simdScale = simd_float3(repeating: Float(max(0.01, k * 0.92))) }
    for (i, d) in trail.enumerated() {
      let v = u - 0.085 * Double(i + 1); let on = (v > 0.42 && v < 1.8 && u < 2.2) || (v > 2.4 && v < 4.15) || (v > 4.85 && v < 5.85)
      d.isHidden = !on; if on { d.simdPosition = simd_float3((v < 2.2 ? way1(v) : v < 4.4 ? way2(v) : way3(v)) + ahead * 0.3); d.simdScale = simd_float3(repeating: Float(1 - Double(i) / 10)) }
    }
    for (i, d) in trail2.enumerated() { let v = u - 0.085 * Double(i + 1), on = v > 7.6 && v < 9.2; d.isHidden = !on; if on { d.simdPosition = simd_float3(way4(v) + ahead * 0.3); d.simdScale = simd_float3(repeating: Float(1 - Double(i) / 10)) } }
    let b = pulse(u, 6.35, 7.75, 0.25), grow = b * (1 + 0.16 * sin(.pi * min(1, max(0, (u - 6.35) / 0.4)))); bubble.isHidden = b < 0.02; bubble.simdScale = simd_float3(repeating: Float(max(0.01, grow))); bubble.simdPosition = simd_float3(bubbleAt)
    screen.emission.intensity = dim * CGFloat(1 + 0.9 * pulse(u, 5.7, 7.6, 0.3))
  }
}
journey(0, "a", start: 0.2); journey(3, "d", start: 4.2); journey(2, "f", start: 8.2)

// MARK: a stranger's phone, turned away at the gate
let stranger = SCNNode(); root.addChildNode(stranger)
do {
  let i = picture("phone"), g = SCNBox(width: 0.5, height: 0.92, length: 0.1, chamferRadius: 0.05), f = mat(i, rough: 0.3, glow: i, power: 0.75); g.materials = [f, black, black, black, black, black]; stranger.addChildNode(SCNNode(geometry: g)); stranger.simdOrientation = facing
}
let knock = 9.9 // seconds
let strangerFrom = simd_double3(gateX + 1.7, 0.8, 9.6), strangerAt = simd_double3(gateX + 0.12, 1.2, 5.15)
func alarm(_ t: Double) -> Double { pulse(t, knock, knock + 1.05, 0.12) * (0.8 + 0.2 * cos((t - knock) * 18)) }
movers.append { t in
  let a = smooth((t - knock + 1.5) / 1.5), b = smooth((t - knock) / 1.5), shown = pulse(t, knock - 1.5, knock + 1.55, 0.35)
  stranger.isHidden = shown < 0.02
  stranger.simdPosition = simd_float3(t < knock ? arc(strangerFrom, strangerAt, 0.5, a) : arc(strangerAt, strangerFrom, 1.5, b)); stranger.simdScale = simd_float3(repeating: Float(max(0.01, shown)))
  stranger.simdOrientation = facing * simd_quatf(angle: Float(t < knock ? 0.05 * sin(t * 8) : 1.5 * b), axis: simd_float3(0, 0, 1))
  let bad = alarm(t), good = min(1, gateGreen.map { $0(t) }.reduce(0, +))
  let c = rgb(0x4FE0AE).blended(withFraction: CGFloat(min(1, bad * 2.2)), of: rgb(0xFF3B26))!
  gateLight.emission.contents = c; gateLight.diffuse.contents = c; gateLight.emission.intensity = CGFloat(0.8 + 1.6 * good + 2.4 * bad)
  veil.emission.contents = c; veil.diffuse.contents = c; veil.transparency = CGFloat((night ? 0.14 : 0.3) + 0.2 * good + 0.45 * bad)
  let hit = min(1, postHit.map { $0(t) }.reduce(0, +)); post.scale = SCNVector3(1 + 0.05 * hit, 1 - 0.05 * hit, 1 + 0.05 * hit); lockGlow.emission.intensity = CGFloat(0.25 + 2.0 * hit)
  let busy = min(1, serverBusy.map { $0(t) }.reduce(0, +)), w = 2 * Double.pi * t / T
  for (m, p) in lights { m.emission.intensity = CGFloat((night ? 1.1 : 0.7) * (0.45 + 0.55 * (sin(w * 9 + p * 2.3) > -0.2 ? 1 : 0)) + 1.6 * busy) }
  shield.emission.intensity = CGFloat((night ? 1.1 : 0.6) * (1 + 0.12 * sin(w * 6)) + 0.9 * bad)
  for (i, n) in tiles.enumerated() {
    let h = min(1, tileHit[i].map { $0(t) }.reduce(0, +)); n.simdPosition = simd_float3(tileAt[i] + upward * (0.07 * sin(w * 2 + Double(i) * 1.1))); n.simdScale = simd_float3(repeating: Float(1 + 0.17 * h))
    n.simdOrientation = facing * simd_quatf(angle: Float(0.22 + 0.08 * sin(w * 2 + Double(i))), axis: simd_float3(0, 1, 0)) * simd_quatf(angle: Float(0.03 * sin(w + Double(i) * 2)), axis: simd_float3(0, 0, 1))
  }
}

// MARK: light
func env(_ top: NSColor, _ side: NSColor, _ low: NSColor) -> NSImage {
  let i = NSImage(size: NSSize(width: 256, height: 128)); i.lockFocus(); NSGradient(colorsAndLocations: (low, 0), (side, 0.45), (side, 0.6), (top, 1))!.draw(in: NSRect(x: 0, y: 0, width: 256, height: 128), angle: 90); i.unlockFocus(); return i
}
scene.lightingEnvironment.contents = night ? env(rgb(0x4B6B93), rgb(0x39546F), rgb(0x1E3140)) : env(rgb(0xFFFFFF), rgb(0xE9F2F0), rgb(0xD8CDBB))
scene.lightingEnvironment.intensity = night ? 0.72 : 0.88
let sun = SCNLight(); sun.type = .directional; sun.castsShadow = true; sun.shadowMapSize = CGSize(width: 4096, height: 4096); sun.shadowSampleCount = 48; sun.shadowRadius = night ? 9 : 7; sun.shadowMode = .forward
sun.automaticallyAdjustsShadowProjection = false; sun.orthographicScale = 11; sun.zNear = 1; sun.zFar = 70; sun.shadowBias = 1.2; sun.shadowColor = NSColor(white: 0, alpha: night ? 0.6 : 0.5)
sun.color = night ? rgb(0x8FB2EA) : rgb(0xFFF4E2); sun.intensity = night ? 210 : 700
let sunNode = SCNNode(); sunNode.light = sun; sunNode.position = SCNVector3(-6, 24, 17); sunNode.look(at: SCNVector3(0, 0, 1)); scene.rootNode.addChildNode(sunNode)
func glowLight(_ p: (Double, Double, Double), _ c: Int, _ power: Double, _ far: Double, shadow: Bool = false) {
  let l = SCNLight(); l.type = .omni; l.color = rgb(c); l.intensity = CGFloat(power * Double(ProcessInfo.processInfo.environment["L"] ?? "0.045")!); l.attenuationStartDistance = 0.4; l.attenuationEndDistance = CGFloat(far); l.attenuationFalloffExponent = 2
  let n = SCNNode(); n.light = l; n.position = SCNVector3(p.0, p.1, p.2); scene.rootNode.addChildNode(n)
}
if night {
  for (x, z) in [(-0.95, -1.4), (3.45, -1.4), (-4.4, 2.2), (0.8, 2.6), (4.6, 2.4)] { glowLight((x, 2.9, z), 0xFFC987, 900, 6.2) }
  glowLight((-4.9, 1.4, -2.4), 0x63F0BC, 420, 3.0); glowLight((gateX, 1.8, 5.2), 0x66EDBE, 380, 3.4); glowLight((postX + 1, 1.8, postZ + 1), 0xFFC98A, 420, 3.6)
}
// the soft shadow under the whole plot
let under: NSImage = { let i = NSImage(size: NSSize(width: 512, height: 512)); i.lockFocus(); let c: CGFloat = night ? 0.7 : 0.27; for k in 0..<60 { let e = CGFloat(k) / 60, m = 8 + 92 * e; rgb(night ? 0x02080C : 0x0C3B33, c * 0.05).setFill(); NSBezierPath(roundedRect: NSRect(x: m, y: m, width: 512 - 2 * m, height: 512 - 2 * m), xRadius: 100 - 70 * e, yRadius: 100 - 70 * e).fill() }; i.unlockFocus(); return i }()
let um = SCNMaterial(); um.lightingModel = .constant; um.diffuse.contents = under; um.blendMode = .alpha; um.writesToDepthBuffer = false
let un = SCNNode(geometry: SCNPlane(width: 18.4, height: 18.2)); un.geometry!.materials = [um]; un.eulerAngles.x = -.pi / 2; un.position = SCNVector3(0, -0.85, 1.7); un.renderingOrder = -10; root.addChildNode(un)

// MARK: drawing
let device = MTLCreateSystemDefaultDevice()!, painter = SCNRenderer(device: device, options: nil)
painter.scene = scene; painter.pointOfView = eye; painter.autoenablesDefaultLighting = false; painter.isJitteringEnabled = false
func draw(_ t: Double) -> CGImage {
  SCNTransaction.begin(); SCNTransaction.disableActions = true; SCNTransaction.animationDuration = 0
  for m in movers { m(t) }
  SCNTransaction.commit(); SCNTransaction.flush()
  let big = painter.snapshot(atTime: t, with: CGSize(width: W * 2, height: H * 2), antialiasingMode: .multisampling4X)
  var r = NSRect(x: 0, y: 0, width: big.size.width, height: big.size.height)
  return big.cgImage(forProposedRect: &r, context: nil, hints: nil)!
}
if out.hasSuffix("mask.png") {
  // Everything that is ever seen in the film, as one shape. The page lets the film fade out around it.
  scene.background.contents = NSColor.clear
  let w = W / 4, h = H / 4; var most = [UInt8](repeating: 0, count: w * h)
  _ = draw(0)
  for n in 0..<96 { autoreleasepool {
    var px = [UInt8](repeating: 0, count: w * h * 4)
    let c = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.draw(draw(Double(n) / 8), in: CGRect(x: 0, y: 0, width: w, height: h)); for i in 0..<(w * h) { most[i] = max(most[i], px[i * 4 + 3]) }
  } }
  let g = CGContext(data: &most, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
  try! NSBitmapImageRep(cgImage: g.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out)); exit(0)
}
if out.hasSuffix(".png") {
  let c = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  _ = draw(still); c.interpolationQuality = .high; c.draw(draw(still), in: CGRect(x: 0, y: 0, width: W, height: H))
  try! NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out)); exit(0)
}
let url = URL(fileURLWithPath: out); try? FileManager.default.removeItem(at: url)
let writer = try! AVAssetWriter(outputURL: url, fileType: .mp4); writer.shouldOptimizeForNetworkUse = true
let rate = Double(ProcessInfo.processInfo.environment["RATE"] ?? "1500000")!
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H, AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2], AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: rate, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: 360]])
let feed = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H])
writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
let frames = Int(T * Double(fps)); _ = draw(0)
for n in 0..<frames { autoreleasepool {
  let i = draw(Double(n) / Double(fps)); while !input.isReadyForMoreMediaData { usleep(1000) }
  var q: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, feed.pixelBufferPool!, &q); let b = q!; CVPixelBufferLockBaseAddress(b, [])
  let c = CGContext(data: CVPixelBufferGetBaseAddress(b), width: W, height: H, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  c.interpolationQuality = .high; c.draw(i, in: CGRect(x: 0, y: 0, width: W, height: H)); CVPixelBufferUnlockBaseAddress(b, []); feed.append(b, withPresentationTime: CMTime(value: CMTimeValue(n), timescale: CMTimeScale(fps)))
} }
input.markAsFinished(); writer.endSession(atSourceTime: CMTime(value: CMTimeValue(frames), timescale: CMTimeScale(fps)))
let done = DispatchSemaphore(value: 0); writer.finishWriting { done.signal() }; done.wait(); print(writer.status.rawValue, frames)

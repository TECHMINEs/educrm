// What the film, the rooms and the portraits are made of: materials, shapes, people, chairs, plants.
import AVFoundation
import AppKit
import CoreText
import Metal
import SceneKit

let args = CommandLine.arguments
/// The first word says which light, the second where the signs lie, the third where the picture goes.
let night = args[1] == "night", signs = args[2], out = args[3], T = 12.0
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

// MARK: people
let skins = [0xC68A5E, 0xA66B43, 0x8A5433, 0xD6A077].map { mat(rgb($0), rough: 0.7) }
let hairs = [0x1E1512, 0x2B1B14, 0x161214].map { mat(rgb($0), rough: 0.55) }
let trousers = mat(rgb(0x33433F), rough: 0.9), shoe = mat(rgb(0x231C19), rough: 0.5)
enum Work { case type, talk, sit }
/// Somebody on a chair, looking along +z.
func person(_ at: SCNNode, _ k: Int, _ cloth: Int, long: Bool, _ work: Work, sofa: Bool = false, turn: Double = 0) {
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
    head.eulerAngles.y = CGFloat(turn + 0.20 * sin(w * 2 + n * 1.7) + 0.08 * sin(w * 5 + n)); head.eulerAngles.x = CGFloat((work == .type ? 0.10 : 0.0) + 0.045 * sin(w * 3 + n * 2.1))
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

func lamp(_ p: (Double, Double, Double), _ to: SCNNode) {
  rod(0.09, 0.03, p, brass, to); rod(0.014, 0.42, (p.0, p.1, p.2), brass, to)
  let s = rod(0.15, 0.15, (p.0, p.1 + 0.38, p.2), mat(rgb(0x14664E), rough: 0.5, glow: rgb(0x14664E), power: night ? 0.35 : 0), top: 0.07, to); _ = s
  add(SCNSphere(radius: 0.055), mat(rgb(0xFFF2CC), glow: rgb(0xFFE2A0), power: night ? 2.6 : 0.8), (p.0, p.1 + 0.39, p.2), to)
}

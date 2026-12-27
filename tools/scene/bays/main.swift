// The rooms of the picture on the page Office, and the portraits: one sheet each.
// On a Mac: swiftc -O parts.swift bays/main.swift -o bays.run, then ./bays.run day signs <folder>.
import AppKit
import Metal
import SceneKit

let scene = SCNScene(); scene.rootNode.addChildNode(root)
let device = MTLCreateSystemDefaultDevice()!, painter = SCNRenderer(device: device, options: nil); painter.scene = scene; painter.autoenablesDefaultLighting = false
func env(_ top: NSColor, _ side: NSColor, _ low: NSColor) -> NSImage {
  let i = NSImage(size: NSSize(width: 256, height: 128)); i.lockFocus(); NSGradient(colorsAndLocations: (low, 0), (side, 0.45), (side, 0.6), (top, 1))!.draw(in: NSRect(x: 0, y: 0, width: 256, height: 128), angle: 90); i.unlockFocus(); return i
}
scene.lightingEnvironment.contents = env(rgb(0xFFFFFF), rgb(0xF2EEE4), rgb(0xDCC9AA)); scene.lightingEnvironment.intensity = 0.74
let sun = SCNLight(); sun.type = .directional; sun.castsShadow = true; sun.shadowMapSize = CGSize(width: 4096, height: 4096); sun.shadowSampleCount = 48; sun.shadowRadius = 9; sun.shadowMode = .forward; sun.automaticallyAdjustsShadowProjection = false
sun.orthographicScale = 9; sun.zNear = 1; sun.zFar = 60; sun.shadowBias = 1.2; sun.shadowColor = NSColor(white: 0, alpha: 0.42); sun.color = rgb(0xFFF1DE); sun.intensity = 520
let sunNode = SCNNode(); sunNode.light = sun; sunNode.position = SCNVector3(-5, 15, 14); sunNode.look(at: SCNVector3(0, 0.8, 0)); scene.rootNode.addChildNode(sunNode)
let camera = SCNCamera(); camera.usesOrthographicProjection = true; camera.zNear = 1; camera.zFar = 80; camera.wantsHDR = true; camera.wantsExposureAdaptation = false; camera.bloomIntensity = 0.12
let eye = SCNNode(); eye.camera = camera; scene.rootNode.addChildNode(eye); painter.pointOfView = eye
/// Looks at a point from the front, a little from above. `high` is how many metres the picture shows from top to bottom.
func aim(_ x: Double, _ y: Double, high: Double, tilt: Double) { camera.orthographicScale = high / 2; let a = tilt * .pi / 180; eye.eulerAngles = SCNVector3(-a, 0, 0); eye.position = SCNVector3(x, y + 30 * sin(a), 30 * cos(a)) }
func shoot(_ w: Int, _ h: Int, clear: Bool = false) -> CGImage {
  scene.background.contents = clear ? NSColor.clear : rgb(0xF6ECD9)
  SCNTransaction.begin(); SCNTransaction.disableActions = true; for m in movers { m(0.9) }; SCNTransaction.commit(); SCNTransaction.flush()
  _ = painter.snapshot(atTime: 0, with: CGSize(width: w, height: h), antialiasingMode: .multisampling4X)
  let big = painter.snapshot(atTime: 0, with: CGSize(width: w * 3, height: h * 3), antialiasingMode: .multisampling4X); var r = NSRect(origin: .zero, size: big.size)
  let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.interpolationQuality = .high; c.draw(big.cgImage(forProposedRect: &r, context: nil, hints: nil)!, in: CGRect(x: 0, y: 0, width: w, height: h)); return c.makeImage()!
}
func save(_ i: CGImage, _ n: String) { try! NSBitmapImageRep(cgImage: i).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/\(n).png")) }
func empty() { for n in root.childNodes { n.removeFromParentNode() }; movers = [] }
let cloths = [0x2F8A6C, 0xC96A4B, 0x4A6FB0, 0x8A5C9A, 0x3F8FA8]
let wallPaint = mat(rgb(0xEFE2CC), rough: 0.95), wallPine = mat(rgb(0x2C7A62), rough: 0.85), wood = mat(rgb(0xD9AE7C), rough: 0.6)
/// Wall, wainscot, floor. One metre is 46 units of the picture, so a room of 191 units is 4.1 m wide.
let unit = 46.5, high = 128 / 46.5
func room(_ w: Double, cool: Bool = false) {
  box(w + 2, 4, 0.2, (0, 0, -1.1), cool ? mat(rgb(0xE3EFEB), rough: 0.9) : wallPaint, r: 0)
  box(w + 2, 0.95, 0.06, (0, 0, -0.98), wallPine, r: 0); box(w + 2, 0.06, 0.1, (0, 0.95, -0.97), teak, r: 0)
  box(w + 2, 0.1, 3.6, (0, -0.1, 0.7), wood, r: 0)
}
func window(_ x: Double) {
  box(0.98, 0.86, 0.06, (x, 1.45, -0.98), teak, r: 0.02); let sky = rgb(0xBFE3F2)
  add(SCNPlane(width: 0.86, height: 0.74), mat(sky, rough: 0.2, glow: sky, power: 0.4), (x, 1.88, -0.94)); box(0.04, 0.76, 0.04, (x, 1.5, -0.93), teak, r: 0.01); box(0.88, 0.035, 0.04, (x, 1.86, -0.93), teak, r: 0.01); box(1.1, 0.05, 0.14, (x, 1.4, -0.92), white, r: 0.01)
}
func hanging(_ x: Double, on: Bool) {
  rod(0.012, 0.6, (x, 2.42, 0.1), brass); rod(0.2, 0.17, (x, 2.27, 0.1), on ? mat(rgb(0x14664E), rough: 0.5) : steel, top: 0.05)
  add(SCNSphere(radius: 0.07), mat(rgb(0xFFF2CC), glow: rgb(on ? 0xFFE2A0 : 0x8A8A80), power: on ? 1.6 : 0.1), (x, 2.27, 0.1))
}
/// Somebody behind a desk, seen from the front. The left part of the table stays free for the sheets of those who wait.
func bay(_ id: Int?, boss: Bool = false) {
  room(5); window(1.18); hanging(0, on: id != nil)
  let g = group((0.18, 0.02, -0.3)); g.scale = SCNVector3(1.12, 1.12, 1.12); let c = group((0, 0.04, 0), turn: id == nil ? 0.5 : 0, g); chair(c, mat(rgb(boss ? 0x8E4B32 : 0x2F6A58), rough: 0.9)); c.scale = SCNVector3(1.05, 1.05, 1.05)
  if let i = id { person(g, i, cloths[(i * 3) % 5], long: i % 2 == 1, .type, turn: 0.06) }
  let w = 3.44, z = 0.62
  box(w, 0.08, 0.8, (0, 0.72, z), boss ? teakDark : teak, r: 0.03); box(w - 0.14, 0.7, 0.06, (0, 0.02, z + 0.28), boss ? teakDark : mat(rgb(0xA9682F), rough: 0.65), r: 0.02)
  let m = group((1.05, 0.8, z + 0.02), turn: 0.42); rod(0.13, 0.02, (0, 0, 0), steel, m); rod(0.025, 0.18, (0, 0, 0), steel, m); box(0.86, 0.54, 0.05, (0, 0.15, 0), black, r: 0.03, m)
  let pic = picture("chatn"); add(SCNPlane(width: 0.78, height: 0.46), id == nil ? mat(rgb(0x3A4644), rough: 0.5) : mat(pic, rough: 0.4, glow: pic, power: 0.8), (0, 0.42, 0.03), m)
  box(0.48, 0.025, 0.16, (0.18, 0.8, z - 0.16), black, r: 0.01)
  if let i = id { rod(0.05, 0.11, (0.56, 0.8, z + 0.2), i % 3 == 0 ? red : i % 3 == 1 ? cream : pine) }
}
// 191 x 128 units, three points for each
let bw = 573, bh = 384
func sheet(_ n: String, _ list: [Int?]) {
  let c = CGContext(data: nil, width: bw * 7, height: bh * 3, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  for (k, id) in list.enumerated() { autoreleasepool { empty(); bay(id); aim(0, high / 2 - 0.07, high: high, tilt: 15); c.draw(shoot(bw, bh), in: CGRect(x: k % 7 * bw, y: (2 - k / 7) * bh, width: bw, height: bh)) } }
  save(c.makeImage()!, n)
}
sheet("rooms", (0..<20).map { $0 } + [nil])
// a room of another team: the light is on, and nothing of it is told
empty(); room(5); window(1.18); window(-1.18); aim(0, high / 2 - 0.07, high: high, tilt: 15); save(shoot(bw, bh), "plain")
// the front desk, 194 units
empty(); room(6); do {
  let g = group((0, 0.02, -0.25)); chair(g, mat(rgb(0x2F6A58), rough: 0.9)); person(g, 8, 0x1F7A5E, long: true, .talk)
  box(2.7, 0.98, 0.5, (0, 0, 0.6), pine, r: 0.05); box(2.86, 0.07, 0.66, (0, 0.98, 0.6), teak, r: 0.03); for i in 0..<9 { box(0.04, 0.82, 0.03, (-1.16 + Double(i) * 0.29, 0.07, 0.86), teak, r: 0.01) }
  rod(0.09, 0.02, (0.95, 1.05, 0.6), brass); ball(0.08, (0.95, 1.09, 0.6), brass); plant(-1.62, 0.2, 0.85, y: 0); aim(0, high / 2 - 0.07, high: high, tilt: 15); save(shoot(582, bh), "front")
}
// the server, 290 units
empty(); room(8, cool: true); do {
  for i in 0..<3 { let x = -2.42 + Double(i) * 0.92; box(0.84, 2.1, 0.7, (x, 0, -0.35), black, r: 0.04); for r in 0..<10 { box(0.72, 0.15, 0.03, (x, 0.13 + Double(r) * 0.19, 0.01), steel, r: 0.01); for l in 0..<5 { let on = (r * 7 + l * 5 + i * 3) % 4 != 0; add(SCNBox(width: 0.06, height: 0.04, length: 0.02, chamferRadius: 0.01), mat(rgb(0x6FE0AE), glow: rgb(l == 4 && r % 3 == 0 ? 0xFFC45A : 0x52E3A4), power: on ? 1.3 : 0.25), (x - 0.27 + Double(l) * 0.095, 0.205 + Double(r) * 0.19, 0.035)) } } }
  aim(0, high / 2 - 0.07, high: high, tilt: 15); save(shoot(870, bh), "server")
}
// the manager, 280 units
empty(); do { bay(11, boss: true); let p = picture("shield"); box(1.36, 0.88, 0.07, (-2.0, 1.2, -0.93), black, r: 0.04); add(SCNPlane(width: 1.26, height: 0.78), mat(p, rough: 0.4, glow: p, power: 0.6), (-2.0, 1.64, -0.88)); box(8, 4, 0.2, (0, 0, -1.1), wallPaint, r: 0); box(8, 0.95, 0.06, (0, 0, -0.98), wallPine, r: 0); box(8, 0.06, 0.1, (0, 0.95, -0.97), teak, r: 0); box(8, 0.1, 3.6, (0, -0.1, 0.7), wood, r: 0); plant(2.45, 0.1, 0.95, y: 0); aim(0, high / 2 - 0.07, high: high, tilt: 15); save(shoot(840, bh), "manager") }
// the stairs, 60 units
empty(); room(3); do { for i in 0..<9 { let x = -0.56 + Double(i) * 0.14, y = Double(i) * 0.33; box(0.3, 0.07, 0.8, (x, y + 0.02, -0.4), teak, r: 0.02); rod(0.014, 0.6, (x, y + 0.08, 0.02), brass) }
  let rail = SCNCapsule(capRadius: 0.03, height: 3.1); add(rail, teakDark, (0.02, 2.0, 0.02)).eulerAngles.z = -0.4 }; aim(0, high / 2 - 0.07, high: high, tilt: 15); save(shoot(180, bh), "stairs")
// outside: letterbox, tree, plant, without a ground
empty(); do {
  let post = group((0, 0, 0)); rod(0.46, 0.14, (0, 0, 0), black, post); rod(0.38, 1.35, (0, 0.12, 0), red, post); rod(0.45, 0.1, (0, 1.44, 0), red, post); ball(0.42, (0, 1.53, 0), red, post).scale = SCNVector3(1, 0.5, 1)
  let gold = mat(rgb(0xF0BE52), rough: 0.3, metal: 0.4, glow: rgb(0xFFC14A), power: 0.25); box(0.46, 0.07, 0.06, (0, 1.2, 0.36), black, r: 0.02, post); box(0.36, 0.32, 0.09, (0, 0.6, 0.37), gold, r: 0.05, post)
  let sh = add(SCNTorus(ringRadius: 0.1, pipeRadius: 0.028), gold, (0, 0.93, 0.4), post); sh.eulerAngles.x = .pi / 2; box(0.05, 0.12, 0.03, (0, 0.69, 0.42), black, r: 0.02, post); aim(0, 0.9, high: 2.1, tilt: 10); save(shoot(240, 420, clear: true), "post")
}
empty(); tree(0, 0, 1.6); aim(0, 1.72, high: 3.7, tilt: 8); save(shoot(330, 420, clear: true), "tree")
empty(); plant(0, 0, 1.2, y: 0); aim(0, 0.72, high: 1.7, tilt: 8); save(shoot(240, 300, clear: true), "plant")
// the portraits
do {
  let c = CGContext(data: nil, width: 192 * 5, height: 192 * 4, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  for i in 0..<20 { autoreleasepool { empty(); person(group((0, 0, 0), turn: -0.16), i, cloths[(i * 3) % 5], long: i % 2 == 1, .sit); aim(0, 1.38, high: 1.06, tilt: 5); c.draw(shoot(192, 192, clear: true), in: CGRect(x: i % 5 * 192, y: (3 - i / 5) * 192, width: 192, height: 192)) } }
  save(c.makeImage()!, "faces")
}

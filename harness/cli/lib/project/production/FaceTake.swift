// iOS host supplies consent, camera permission and its own ARSession.
// Call append from a single session callback queue. No images are retained.
import Foundation
import ARKit

struct FaceTake: Encodable {
    struct Sample: Encodable {
        let time: Double
        let face: [String: Float]
    }
    enum Failure: Error { case tracking, clock }
    var offset: Double = 0
    private(set) var samples: [Sample] = []

    mutating func append(_ frame: ARFrame, start: TimeInterval) throws {
        let faces = frame.anchors.compactMap { $0 as? ARFaceAnchor }
        guard faces.count == 1, let actor = faces.first, actor.isTracked else { throw Failure.tracking }
        let time = frame.timestamp - start
        guard time.isFinite, time > (samples.last?.time ?? -.infinity) else { throw Failure.clock }
        let pairs = actor.blendShapes.map { ($0.key.rawValue, $0.value.floatValue) }
        samples.append(Sample(time: time, face: Dictionary(uniqueKeysWithValues: pairs)))
    }

    func save(_ target: URL) throws {
        try JSONEncoder().encode(self).write(to: target, options: .withoutOverwriting)
    }
}

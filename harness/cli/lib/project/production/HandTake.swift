// visionOS. The host owns the authorized HandTrackingProvider session.
// Capture a reference pose matching the character bind pose in the same space.
import ARKit
import simd
import Foundation

struct HandTake: Encodable {
    enum Failure: Error { case tracking, calibration, clock }
    struct Sample: Encodable {
        let time: Double
        let root: [Float]
        let bones: [String:[Float]]
    }
    var offset: Double = 0
    private(set) var samples: [Sample] = []

    static func orientations(_ anchor: HandAnchor) throws -> [String:simd_quatf] {
        guard anchor.isTracked, let skeleton = anchor.handSkeleton else { throw Failure.tracking }
        let side = anchor.chirality == .left ? "Left" : "Right"
        let fingers: [(String,[HandSkeleton.JointName])] = [
            ("Thumb",[.thumbKnuckle,.thumbIntermediateBase,.thumbIntermediateTip]),
            ("Index",[.indexFingerKnuckle,.indexFingerIntermediateBase,.indexFingerIntermediateTip]),
            ("Middle",[.middleFingerKnuckle,.middleFingerIntermediateBase,.middleFingerIntermediateTip]),
            ("Ring",[.ringFingerKnuckle,.ringFingerIntermediateBase,.ringFingerIntermediateTip]),
            ("Little",[.littleFingerKnuckle,.littleFingerIntermediateBase,.littleFingerIntermediateTip])
        ]
        var result = [side+"Hand":simd_quatf(anchor.originFromAnchorTransform)]
        for (finger, joints) in fingers {
            for (i, name) in joints.enumerated() {
                let joint = skeleton.joint(name)
                guard joint.isTracked else { throw Failure.tracking }
                result[side+finger+String(i+1)] = simd_quatf(anchor.originFromAnchorTransform * joint.anchorFromJointTransform)
            }
        }
        return result
    }

    mutating func append(time: Double, root: SIMD3<Float>, left: HandAnchor, right: HandAnchor,
                         reference: [String:simd_quatf], forearmDeltas: [String:simd_quatf]) throws {
        guard time.isFinite, time > (samples.last?.time ?? -.infinity) else { throw Failure.clock }
        guard left.chirality == .left, right.chirality == .right else { throw Failure.tracking }
        var bones = [String:[Float]]()
        for anchor in [left,right] {
            let side = anchor.chirality == .left ? "Left" : "Right"
            let current = try Self.orientations(anchor)
            func delta(_ key: String) throws -> simd_quatf {
                guard let q = current[key], let bind = reference[key] else { throw Failure.calibration }
                return (q * bind.inverse).normalized
            }
            for key in current.keys {
                let parent: simd_quatf
                if key == side+"Hand" {
                    guard let arm = forearmDeltas[side] else { throw Failure.calibration }
                    parent = arm
                } else if key.hasSuffix("1") {
                    parent = try delta(side+"Hand")
                } else {
                    parent = try delta(String(key.dropLast()) + (key.hasSuffix("2") ? "1" : "2"))
                }
                let q = try (parent.inverse * delta(key)).normalized.vector
                bones[key] = [q.x,q.y,q.z,q.w]
            }
        }
        samples.append(Sample(time:time,root:[root.x,root.y,root.z],bones:bones))
    }

    func save(_ target: URL) throws {
        try JSONEncoder().encode(self).write(to:target,options:.withoutOverwriting)
    }
}

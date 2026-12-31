// macOS 14+, AVFoundation and Vision. No camera, microphone, upload or model download.
import Foundation
import Vision
import AVFoundation
import ImageIO

enum Failure: Error { case arguments, duration, multiplePeople, incompleteFace, missingPerson(Int) }

func aspect(_ region: VNFaceLandmarkRegion2D?, _ box: CGRect) throws -> Double {
    guard let points = region?.normalizedPoints, points.count >= 4 else { throw Failure.incompleteFace }
    let xs = points.map { $0.x * box.width }
    let ys = points.map { $0.y * box.height }
    let width = xs.max()! - xs.min()!
    guard width > 0 else { throw Failure.incompleteFace }
    return (ys.max()! - ys.min()!) / width
}

@available(macOS 14.0, *)
func measure(_ image: CGImage, _ index: Int, _ face: Bool) throws -> [String: Any] {
    let body = VNDetectHumanBodyPose3DRequest()
    let expression = VNDetectFaceLandmarksRequest()
    let people = VNDetectHumanBodyPoseRequest()
    var requests: [VNRequest] = [people, body]
    if face { requests.append(expression) }
    try VNImageRequestHandler(cgImage: image).perform(requests)
    guard (people.results?.count ?? 0) <= 1 else { throw Failure.multiplePeople }
    guard let actor = body.results?.first else { throw Failure.missingPerson(index) }
    typealias J = VNHumanBodyPose3DObservation.JointName
    let joints: [String: J] = ["hips":.root,"spine":.spine,"neck":.centerShoulder,"head":.centerHead,
        "leftHip":.leftHip,"leftKnee":.leftKnee,"leftFoot":.leftAnkle,
        "rightHip":.rightHip,"rightKnee":.rightKnee,"rightFoot":.rightAnkle,
        "leftArm":.leftShoulder,"leftElbow":.leftElbow,"leftHand":.leftWrist,
        "rightArm":.rightShoulder,"rightElbow":.rightElbow,"rightHand":.rightWrist]
    var positions = [String:[Float]]()
    for (name, key) in joints {
        let v = try actor.recognizedPoint(key).position.columns.3
        positions[name] = [v.x,v.y,v.z]
    }
    var weights = [String:Double]()
    if face {
        guard expression.results?.count == 1, let person = expression.results?.first,
              let landmarks = person.landmarks else { throw Failure.incompleteFace }
        let box = CGRect(x:0,y:0,width:person.boundingBox.width * CGFloat(image.width),
                         height:person.boundingBox.height * CGFloat(image.height))
        weights["JawOpen"] = try aspect(landmarks.innerLips,box) / 0.55
        weights["BlinkLeft"] = 1 - (try aspect(landmarks.leftEye,box)) / 0.32
        weights["BlinkRight"] = 1 - (try aspect(landmarks.rightEye,box)) / 0.32
    }
    return ["points":positions, "face":weights]
}

func run() async throws {
    let args = CommandLine.arguments
    guard #available(macOS 14.0, *), args.count == 4 || (args.count == 5 && args[4] == "--face"),
          let fps = Int(args[2]), (1...120).contains(fps) else {throw Failure.arguments}
    let movie = AVURLAsset(url:URL(fileURLWithPath:args[1]))
    let reader = AVAssetImageGenerator(asset:movie)
    reader.appliesPreferredTrackTransform = true
    reader.maximumSize = CGSize(width:1920,height:1920)
    reader.requestedTimeToleranceBefore = .zero
    reader.requestedTimeToleranceAfter = CMTime(value:1,timescale:CMTimeScale(fps))
    let count = try await movie.load(.duration).seconds * Double(fps)
    guard count.isFinite, count >= 3, count <= 18000 else { throw Failure.duration }
    var frames = [[String:Any]]()
    for i in 0..<Int(count) {
        let (image,_) = try await reader.image(at:CMTime(value:CMTimeValue(i),timescale:CMTimeScale(fps)))
        let frame = try autoreleasepool { try measure(image,i,args.count == 5) }
        frames.append(frame)
    }
    try JSONSerialization.data(withJSONObject:["fps":fps,"frames":frames])
        .write(to: URL(fileURLWithPath:args[3]),options:.withoutOverwriting)
}
do {try await run()} catch {
    FileHandle.standardError.write(Data("Vision capture failed: \(error)\n".utf8))
    exit(2)
}

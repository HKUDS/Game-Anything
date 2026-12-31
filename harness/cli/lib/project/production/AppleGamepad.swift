// Apple hosts using GameController. The console SDK path uses console_port.hpp.
import Foundation
import GameController

@MainActor
final class AppleGamepad {
    struct Profile: Decodable {
        let target, accept, cancel, menu: String
    }
    struct Config: Decodable {
        let version, quotaBytes: Int
        let profiles: [Profile]
    }
    struct Save: Codable {
        let version: Int
        let owner: UUID
        let platform: String
        let revision: UUID
        let data: Data
    }
    enum Failure: Error { case platform, invalid, quota, conflict, inactive }
    enum Action { case accept, cancel, menu }
    private let config: Config
    private let owner: UUID
    let profile: Profile
    private let slot: URL
    private var revision: UUID?
    private weak var pad: GCController?
    private var prior = Set<String>()
    private var armed = false
    private(set) var active = false

    init(platform: String, owner: UUID, directory: URL) throws {
        let cfg = try JSONDecoder().decode(Config.self,from:Data(#"@profiles@"#.utf8))
        guard let profile = cfg.profiles.first(where: { $0.target == platform }) else { throw Failure.platform }
        self.profile = profile
        config = cfg
        self.owner = owner
        try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
        slot = directory.appendingPathComponent(platform + "-" + owner.uuidString + ".json")
    }

    func connect(_ controller: GCController?) {
        pad = controller
        prior = []
        armed = false
    }

    func poll(swap: Bool = false) -> [Action] {
        guard let pad, GCController.controllers().contains(where:{ $0 === pad }),
              let state = pad.extendedGamepad else { connect(nil); return [] }
        var pressed = Set<String>()
        if state.buttonA.isPressed { pressed.insert(swap ? profile.cancel : profile.accept) }
        if state.buttonB.isPressed { pressed.insert(swap ? profile.accept : profile.cancel) }
        if state.buttonMenu.isPressed { pressed.insert(profile.menu) }
        return input(pressed)
    }

    func input(_ pressed: Set<String>) -> [Action] {
        guard active else { return [] }
        defer { prior = pressed }
        if !armed { armed = pressed.isEmpty; return [] }
        let edges = pressed.subtracting(prior)
        var result = [Action]()
        if edges.contains(profile.accept) { result.append(.accept) }
        if edges.contains(profile.cancel) { result.append(.cancel) }
        if edges.contains(profile.menu) { result.append(.menu) }
        return result
    }

    private func read() throws -> Save? {
        do {
            let raw = try Data(contentsOf:slot)
            guard raw.count <= config.quotaBytes else { throw Failure.quota }
            let save = try JSONDecoder().decode(Save.self,from:raw)
            guard save.platform == profile.target, save.owner == owner,
                  save.version == config.version, !save.data.isEmpty else { throw Failure.invalid }
            return save
        } catch CocoaError.fileReadNoSuchFile { return nil }
    }

    func resume(validate: (Data) -> Bool) throws -> Data? {
        active = false
        armed = false
        let record = try read()
        if let record {
            guard validate(record.data) else { throw Failure.invalid }
        } else if revision != nil { throw Failure.conflict }
        revision = record?.revision
        active = true
        return record?.data
    }

    func suspend(_ data: Data) throws {
        guard active else { throw Failure.inactive }
        active = false
        guard !data.isEmpty else { throw Failure.invalid }
        guard try read()?.revision == revision else { throw Failure.conflict }
        let record = Save(version:config.version,owner:owner,platform:profile.target,revision:UUID(),data:data)
        let raw = try JSONEncoder().encode(record)
        guard raw.count <= config.quotaBytes else { throw Failure.quota }
        try raw.write(to:slot,options:.atomic)
        revision = record.revision
    }
}

#pragma once
#include <cstddef>
#include <cstdint>
#include <string_view>

// C++17, game-thread only. Queue partner callbacks to the game thread.
// IDs are opaque local handles assigned by the game's trusted platform layer.
namespace ga::console {
struct Profile {
    std::string_view target, accept, cancel, menu;
};
inline constexpr Profile profiles[] = {
@rows@
};
inline constexpr std::uint32_t format_version = @version@;
inline constexpr std::size_t quota_bytes = @quota@;

enum class Action { none, accept, cancel, menu };
enum class Phase { closed, loading, active, saving, suspended, recovery };
enum class Result { ok, empty, failed };
struct Ticket {
    std::uint64_t sequence, owner;
    Phase phase;
};
struct SaveInfo {
    std::string_view target;
    std::uint64_t owner;
    std::uint32_t version;
    std::size_t bytes;
};

class Port {
    Profile profile_;
    Phase phase_ = Phase::closed;
    std::uint64_t sequence_ = 0, owner_ = 0, pad_ = 0;
    bool pending_resume_ = false;
    bool current(Ticket t) const noexcept {
        return t.owner == owner_ && t.phase == phase_ && t.sequence == sequence_;
    }
    Ticket begin(Phase next) noexcept {
        phase_ = next;
        return {++sequence_, owner_, phase_};
    }
public:
    explicit Port(Profile p) noexcept : profile_(p) {}
    Port(const Port&) = delete;
    Port& operator=(const Port&) = delete;

    Phase phase() const noexcept { return phase_; }
    bool bind(std::uint64_t owner, std::uint64_t controller) noexcept {
        if (!owner || !controller || phase_ != Phase::closed) return false;
        owner_ = owner;
        pad_ = controller;
        begin(Phase::loading);
        return true;
    }
    Ticket ticket() const noexcept { return {sequence_, owner_, phase_}; }
    bool controller(std::uint64_t owner, std::uint64_t id) noexcept {
        if (owner != owner_ || phase_ == Phase::closed) return false;
        pad_ = id; // zero disconnects
        return true;
    }
    Action input(std::uint64_t owner, std::uint64_t id, std::string_view key) const noexcept {
        if (phase_ != Phase::active || owner_ != owner || !id || pad_ != id) return Action::none;
        if (key == profile_.accept) return Action::accept;
        if (key == profile_.cancel) return Action::cancel;
        if (key == profile_.menu) return Action::menu;
        return Action::none;
    }
    // ok means the host has validated and decoded the entire payload.
    // Only a fresh sign-in may initialize an empty slot.
    bool loaded(Ticket t, Result status, SaveInfo save = {}) noexcept {
        if (phase_ != Phase::loading || !current(t)) return false;
        const bool valid = status == Result::ok && save.target == profile_.target &&
            save.owner == owner_ && save.version == format_version &&
            save.bytes > 0 && save.bytes <= quota_bytes;
        const bool fresh = status == Result::empty && !pending_resume_;
        pending_resume_ = false;
        begin((valid || fresh) ? Phase::active : Phase::recovery);
        return valid || fresh;
    }
    bool suspend(std::uint64_t owner, std::size_t serialized_bytes) noexcept {
        if (owner != owner_ || phase_ != Phase::active) return false;
        if (!serialized_bytes || serialized_bytes > quota_bytes) {
            begin(Phase::recovery);
            return false;
        }
        begin(Phase::saving);
        return true;
    }
    bool saved(Ticket t, bool committed) noexcept {
        if (phase_ != Phase::saving || !current(t)) return false;
        begin(!committed ? Phase::recovery : pending_resume_ ? Phase::loading : Phase::suspended);
        return committed;
    }
    bool resume(std::uint64_t owner) noexcept {
        if (owner != owner_ || (phase_ != Phase::saving && phase_ != Phase::suspended &&
            phase_ != Phase::recovery)) return false;
        pending_resume_ = true;
        if (phase_ != Phase::saving) begin(Phase::loading);
        return true;
    }
    // Invalidate outstanding callbacks even if this same user signs in again.
    bool signout(std::uint64_t owner) noexcept {
        if (!owner || owner != owner_) return false;
        owner_ = pad_ = 0;
        pending_resume_ = false;
        begin(Phase::closed);
        return true;
    }
};
}

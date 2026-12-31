#include "console_port.hpp"
#include <cstdio>
using namespace ga::console;
#define CHECK(expr) do { if (!(expr)) { std::fprintf(stderr, "Failed line %d\n", __LINE__); return 1; } } while (false)
int main() {
    for (const auto& p : profiles) {
        Port port(p);
        const SaveInfo save{p.target, 11, format_version, 48};
        CHECK(port.bind(11, 7));
        CHECK(port.input(11, 7, p.accept) == Action::none);
        CHECK(port.loaded(port.ticket(), Result::empty));
        CHECK(port.input(11, 7, p.accept) == Action::accept);
        CHECK(port.input(11, 7, p.cancel) == Action::cancel);
        CHECK(port.input(11, 7, p.menu) == Action::menu);
        CHECK(port.controller(11, 0));
        CHECK(port.input(11, 7, p.accept) == Action::none);
        CHECK(!port.controller(12, 7));
        CHECK(port.controller(11, 9));
        CHECK(port.input(11, 7, p.accept) == Action::none);
        CHECK(port.input(11, 9, p.accept) == Action::accept);
        CHECK(port.suspend(11, save.bytes));
        const auto write = port.ticket();
        CHECK(port.input(11, 9, p.accept) == Action::none);
        CHECK(!port.resume(12));
        CHECK(port.resume(11));
        CHECK(port.saved(write, true));
        CHECK(!port.saved(write, true));
        CHECK(!port.loaded(port.ticket(), Result::empty));
        CHECK(port.resume(11));
        CHECK(!port.loaded(port.ticket(), Result::ok, {p.target, 12, format_version, 48}));
        CHECK(port.resume(11));
        CHECK(port.loaded(port.ticket(), Result::ok, save));
        CHECK(!port.suspend(11, quota_bytes + 1));
        CHECK(port.phase() == Phase::recovery);
        CHECK(port.resume(11));
        const auto late = port.ticket();
        CHECK(port.signout(11));
        CHECK(port.bind(11, 9));
        CHECK(!port.loaded(late, Result::ok, save));
        CHECK(port.loaded(port.ticket(), Result::ok, save));
        CHECK(port.suspend(11, 10));
        CHECK(!port.saved(port.ticket(), false));
        CHECK(port.phase() == Phase::recovery);
        std::printf("%s local C++ lifecycle passed\n",p.target.data());
    }
}

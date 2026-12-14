# City-builder environment

Build roads, plan land use or configure a shared network, then dispatch a delivery. The entry task draws an existing district and asks for one successful delivery over its three permits. The two higher tiers commission all ten districts within the tier's delivery allowance. The browser campaign starts with ten districts.

The environment is deterministic by seed, difficulty and action sequence. The observation exposes current survey data, infrastructure and service outcomes. Future draws change in the counterfactual without appearing in the public observation.

Train on `family-level`, validate on `family-raised`, and hold out `family-switch` and `family-reverse`. The families vary road exposure and upstream routing on later permits. Named entry trials use the junction, survey and reversed-routing districts, with a common first permit for a matched draw.

Random play samples legal actions. The informed policy compares current road and plan forecasts and exercises the available rehearsals. The verifier returns commissioned districts and missed deliveries.

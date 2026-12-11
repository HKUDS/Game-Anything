# Settling solids model

Model: settling-solids-model@3.0
Amount unit: solids-mass unit

Each operating window services one address if the connected route stays within the permit's processing and time limits. Each district requires at least one successful delivery and allows at most one miss. The campaign also has an overall miss allowance.

## K1 · Source loading

Multiply throughput per model area by exposed area and the dimensionless solids loading fraction to get relative suspended solids mass. The permit can add background or batch loads. The survey and permit factors change the modeled amount; they do not estimate real plant removal efficiency.

## K2 · Storage ledger

The sludge compartment starts at its permit's occupancy. A planned purge happens before the incoming batch. During the batch, captured mass is the lesser of incoming mass and available capacity. Zero capacity or a full compartment gives zero capture. An exactly fitting batch sends nothing onward; above the available capacity, only surplus travels to the next settling unit. Captured mass carries into the next batch. The model adds no concurrent removal or settling kinetics.

## K3 · Directed paths

The inlet feeds the treatment unit on the path to the outlet. A unit on a bypass captures none of the inlet load. The connected position can change with a reversed branch. A junction can split the surplus if the connected store captures some of the batch.

## K4 · Peak limits

Divide each outgoing mass by its batch duration to give solids-mass units per model time unit. The relevant route is available at its cutoff and closes above it. Each route and each batch can impose a different constraint, so a shorter batch that meets the time window may still exceed the rate limit.

[EPA, Primary Clarification for Operators](https://www.epa.gov/system/files/documents/2023-09/230824_primary-clarification-for-operators_slides.pdf) discusses hydraulic loading and peak-flow effects on clarification. This local model uses an authored solids-mass ledger and rate cutoff for decisions. Real clarifiers also depend on hydraulic flow, geometry, particle properties and removal efficiency.

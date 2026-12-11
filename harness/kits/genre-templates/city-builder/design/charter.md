# Stormwater catchment model

Model: stormwater-catchment-model@3.0
Amount unit: water-volume unit

Each delivery window serves one address if its route and receiving district remain open and the delivery meets the permit deadline. Each district requires at least one successful delivery and allows at most one miss. The campaign also has an overall miss allowance.

## K1 · Source loading

Multiply rainfall depth by surveyed area and a dimensionless runoff coefficient to get relative water volume. The model adds permit-level inputs for background rainfall, development and extra pulses where applicable. Scenario multipliers scale exposure and load; the normalized result does not estimate site runoff in physical units.

## K2 · Storage ledger

The basin starts with the permit's specified occupancy. A scheduled release occurs before the incoming pulse. With no concurrent discharge, captured water is the lesser of incoming volume and free volume. At zero free volume the entire inflow spills to the overflow channel. At exact capacity there is no spill; above capacity only the excess leaves. Retained water remains for the next pulse.

## K3 · Directed paths

The local topology runs from lot to basin to crossing. A basin on an unconnected branch takes up none of the lot's water. A permit can reverse the connected branch. An overflow junction can divert a specified fraction of the excess to a second link when the connected store captures part of the pulse.

## K4 · Peak limits

Divide each excess stream's water volume by its pulse duration to get water-volume units per model time unit. A crossing closes strictly above its permit limit; it is open at equality. The ridge has a separate limit and the two-pulse permit compares both pulses before deciding whether service can proceed. Shorter pulses may trade time against a larger rate.

[USGS, Stormwater Runoff in Urban Watersheds](https://www.usgs.gov/media/images/stormwater-runoff-urban-watersheds) describes the effect of impervious cover. [EPA, Dry Detention Ponds](https://www.epa.gov/system/files/documents/2021-11/bmp-dry-detention-ponds.pdf) describes temporary storage and changes in peak discharge. The routing, thresholds and delivery schedule above are the local game model.

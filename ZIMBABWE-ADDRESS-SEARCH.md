# Zimbabwe nationwide address search
Sources:
- https://download.geofabrik.de/africa/zimbabwe.html — complete mapped OSM extract (PBF).
- https://openstreetdata.org/ — Zimbabwe street and house datasets.
- https://zimgeoportal.org.zw/datasets/harare-suburbs/ — suburb boundary supplement.
- https://zimgeoportal.org.zw/datasets/ — administrative boundaries and other public sources.
Use an OSM extract, not the public Nominatim service for autocomplete: https://operations.osmfoundation.org/policies/nominatim/
Plan: extract named streets, place nodes, address-tagged buildings/nodes and landmarks; normalize and de-duplicate, preserve OSM IDs and attribution, join province/district/suburb boundaries. Store separately from private job contact data. Use an indexed Postgres search table or self-hosted geocoder with ranked exact/prefix/fuzzy search, locality context, and limit 8. Never infer a missing house number. Provide manual address, landmark and customer-confirmed map pin fallback. Update extracts periodically and honor ODbL and other dataset licenses.
Before claim: use only catalog area centroid; the 7 km map bounding extent is illustrative, not a guarantee that the customer's site is inside it. After claim: existing market_claim_details returns exact coordinates/address only under consent. Avoid logging private address input in public analytics. Use an appropriately licensed tile provider for nationwide scale.
The compact business queue currently loads up to 200 recent results, with 30 displayed per expansion. This is not server-side historical pagination; implement cursor pagination and server-side filters before nationwide production load, and benchmark query/claim latency. No live migration or data import performed.

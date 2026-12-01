# Diagnostic overlay: from scenario probabilities to element status

The web app draws colour-coded lines and zones on the 3D bridge after a diagnosis. This document is the single rule behind them. The web app parses the two tables below at build time (`web/src/overlay/mapping.ts`), so the overlay always follows what is written here.

## 1. What the overlay can and cannot say

The models classify a whole recording into one of the 17 damage scenarios and, through `docs/rul_method.md`, into a Damage Severity Index (DSI). **They do not localise damage from the sensor data.** No model output says where on the bridge a crack, settlement or rupture is.

The overlay therefore marks the structural elements that the *predicted damage types* affect, weighted by how much probability the classifier gave to each type. The marked locations are **inferred from the predicted damage type, not sensor-localised**. The app states this on the overlay panel every time it is shown.

## 2. Mechanisms and the elements they affect

Each scenario's damage state comes from `web/src/bridge/scenarios.ts` (`damageFor`), which follows rule 3 of `docs/rul_method.md`: from scenario 8 on, damage is cumulative, so a later scenario also carries the mechanisms of the earlier ones. Every mechanism present in a scenario's damage state contributes to the elements listed for it.

Primary elements are the members the mechanism acts on directly. Secondary elements are the members next to them that carry the consequence, such as the girder spans either side of a settling pier. The scenario's own mechanism counts in full; a mechanism inherited from an earlier cumulative scenario counts at half weight, because it is residual damage that the predicted scenario did not add.

| Role | Weight |
|---|---|
| Primary element of the scenario's own mechanism | 1 |
| Secondary element of the scenario's own mechanism | 0.5 |
| Primary element of an inherited mechanism | 0.5 |
| Secondary element of an inherited mechanism | 0.25 |

| Mechanism | Scenarios | Primary elements | Secondary elements |
|---|---|---|---|
| reference | 0, 7 | none | none |
| settlement-system | 1 | none | none |
| settlement | 2, 3, 4, 5 | `pierK` | `span1`, `span2` |
| tilt | 6 | `pierK` | `span1`, `span2` |
| spalling | 8, 9 | `span2` | none |
| landslide | 10 | `abutK`, `approachK` | `span1` |
| hinge | 11 | `colsK` | `span1` |
| anchors | 12, 13 | `anchorsK` | `tendons` |
| tendons | 14, 15, 16 | `tendons`, `span2` | none |

Element names on each scene:

| Element | Z24 overpass | Illustrative crossing |
|---|---|---|
| `abutK` | Koppigen abutment | West abutment |
| `approachK` | Approach slab, Koppigen | West approach slab |
| `colsK` | End columns and concrete hinge, Koppigen | West bearing columns and hinge |
| `span1` | Side span, Koppigen | West span |
| `pierK` | Koppigen pier | Pier P1 |
| `span2` | Main span | Main span |
| `tendons` | Post-tensioning tendons | Post-tensioning tendons |
| `anchorsK` | Tendon anchor heads, Koppigen end | Tendon anchor heads, west end |
| `pierU` | Utzenstorf pier | Pier P2 |
| `span3` | Side span, Utzenstorf | East span |
| `colsU` | End columns, Utzenstorf | East bearing columns |
| `abutU` | Utzenstorf abutment | East abutment |
| `approachU` | Approach slab, Utzenstorf | East approach slab |

## 3. Element DSI

For one recording the API returns the probability `p_c` of each scenario `c`. With `DSI_c` the defined DSI of scenario `c` (`docs/rul_method.md`, section 2) and `w(c, e)` the largest weight from the table above that element `e` receives in the damage state of scenario `c` (0 if no mechanism of `c` touches it):

```
element DSI(e) = sum over c of  p_c * w(c, e) * DSI_c
```

This is the share of the expected DSI that the predicted damage types attribute to that element. It lives on the same 0 to 1 scale as the DSI, so the status thresholds can reuse the severity tiers.

## 4. Status thresholds

| Status | Element DSI | Colour | Mark |
|---|---|---|---|
| Sound | below 0.15 | green | check icon, thin solid line |
| Warning | 0.15 to below 0.40 | yellow | exclamation icon, dashed line |
| Critical | 0.40 and above | red | cross icon, thick double line with hatched zone |

The thresholds are the lower bounds of the Minor and Moderate tiers in `docs/rul_method.md` section 5. An element is marked Critical when the damage types attributed to it carry, on their own, an expected severity in the tiers whose recommended action is a structural assessment and a repair plan or more (Moderate and above). The overlay's "Critical" is an element status, not the Critical severity tier (DSI 0.80 to 1.00) of the whole bridge. Colour is never the only signal: every marked element also carries its status word, an icon and a line pattern.

## 5. True-state comparison

For built-in test recordings the true scenario is known. The app can draw the same overlay for the true scenario (probability 1 on the true class) as a ghost next to the predicted one, so a wrong prediction is visible element by element.

## 6. Limitations

- The element weights are an engineering reading of the scenario descriptions in `docs/dataset.md`, not a result of the models.
- A recording split between two unrelated scenarios (for example Reference 1 and 6 tendons ruptured, a known confusion) spreads element DSI over the elements of both, which is the honest picture of that uncertainty.
- The crossing scene uses the same elements and rule on a generic bridge. It is an illustration, not a model of the Z24.

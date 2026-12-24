# Interactive values & draggable points

All **33 scenes across the nine topics** now expose at least one numeric control and at least one draggable vertex. Values are merged into `SceneValues`; the figure, the proof statements and the live labels recompute on every change.

## How it works

`Scene.params` declares numeric sliders (`hidden: true` for internal coordinates such as a vertex's x/y). `ScenePlayer` renders the visible ones in the compact “互動數值 · live values” strip above the figure, together with a number input and a reset button. `DragPoint` converts pointer coordinates into SVG user space and reports them to the scene, which clamps the value and writes it back through `onChange`.

## Coverage

| Topic | Scene | Numeric control(s) | Drag |
| --- | --- | --- | --- |
| Angles | Angles at a point | ∠AOB, ∠BOC | B, C |
| Angles | Adjacent angles on a line | ∠AOC | C |
| Angles | Vertically opposite angles | ∠AOC | C |
| Parallel | Corresponding angles | transversal position | E |
| Parallel | Alternate angles | transversal angle | E |
| Parallel | Interior angles | transversal angle | E |
| Parallel | Distance between parallels | distance h | foot |
| Triangle | Angle sum | C horizontal position, C height | C |
| Triangle | Exterior angle | ∠A | C |
| Triangle | Isosceles base angles | apex ∠A | A |
| Congruent | SSS | ∠BAC | C |
| Congruent | SAS | included ∠A | C |
| Congruent | ASA / AAS | ∠B, ∠C | A |
| Congruent | RHS | leg AC | A |
| Congruent | Why not SSA? | ∠A, CB | C, B′ |
| Similar | AAA / equiangular | ratio k | E |
| Similar | 3 sides / 2 sides & included angle | ratio k | F |
| Similar | Ratio of areas | base DE | F |
| Similar | Mid-point theorem | BC length | A |
| Four centres | Centroid | BC, A height | A, B, C |
| Four centres | Circumcentre | BC, A height | A, B, C |
| Four centres | Incentre | BC, A height | A, B, C |
| Four centres | Orthocentre | BC, A height | A, B, C |
| Four centres | Euler line (extra) | BC, A height | A, B, C |
| Parallelogram | Opposite sides & angles | D horizontal position, D height | D |
| Parallelogram | Diagonals bisect each other | ∠DAB | D |
| Parallelogram | Test for a parallelogram | ∠DAB | D |
| Quadrilaterals | Rectangle | width AB, height BC | B |
| Quadrilaterals | Rhombus | half-diagonals AM, BM | A, B |
| Quadrilaterals | Kite | A height, BM | A, B |
| Polygon | Sum of interior angles | n = 3–12 | rotate by dragging |
| Polygon | Sum of exterior angles | size scale | all five vertices |
| Polygon | Regular polygons | n = 3–12 | rotate by dragging |

Every scene therefore supports both “輸入數值” and “移動點”; the draggable handles are the small rings on the vertices. The reset button restores the scene's default values.

Totals remain **9 topics / 33 scenes / 178 steps**.

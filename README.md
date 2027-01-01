# Science visualizations

Interactive explorations, served from the landing page `index.html`.

## Rainbows

A page at `rainbows/`, in three dimensions at every scale, from the whole Earth down to single molecules.

| Scale | Size | What you see |
| --- | --- | --- |
| Orbit | 10 000 km | The Earth in parallel sunlight, where you stand, and the cone of your bow |
| Rain | 1 km to 1 m | A field with the Sun behind you: the bows on the far rain, and 30 000 near drops, each coloured by what it sends to your eye |
| Drop | 1 mm | One drop traced in 3D: every route the light takes, with its share of the energy |
| Surface | 1 µm | The exact field where light crosses the water's surface, on the drop's own curving skin |
| Molecules | 1 nm | One wave crossing into water at an angle you set, and the electrons its field moves: why each wavelength is slowed, and so bent, by a different amount |

- **Follow the light** picks out what comes from the Sun, or only what ends up in your eye.
- **Show light as** switches between particles (rays and photons) and waves (crests), where both make sense.
- The camera at each scale turns and zooms only within fixed limits, and "Reset view" (or a double click) returns it.
- The address bar tracks the scale and settings after `#`, so a view can be bookmarked or shared.
- The scales are one connected world. Each deeper scene sits inside the one above at its true place,
  size and orientation (the sky where you stand on the globe, the drop in the rain, a patch of surface
  tangent to the drop where the ray crosses it), and moving between scales is a single camera flight.
- The land on the globe is the real Earth's (`rainbows/earth.jpg`, 2048 × 1024). It is NASA's Blue Marble picture with the
  sea set to one color, inside coastlines from Natural Earth, and with simple late-winter ice near the North Pole. Both
  sources are in the public domain. You stand at 24.8° N, 82° E, in the north of India, on a late afternoon in March, and
  the Sun slider sets the hour. Fine detail in the land as the camera comes down, and all the clouds, are generated.
- The air around the globe is computed: sunlight scattered once by air, short wavelengths most, with ozone's absorption and
  the Earth's shadow. The Sun's glint on the sea is spread by waves in a 7 m/s wind (Cox and Munk 1954). The air is drawn 16 times thicker than it is, and the page says so.
- The ring and dot at "You are here" are a marker
  and nothing more; they fade as the camera dives towards them. The cloud also parts around your spot
  as the camera comes down on it, which is staging and not weather. The cloud pattern does not
  move: weather crosses a few kilometres in the time the picture plays, too little to see from orbit.
- The Rain scale used to be two, Sky and Rain. It is now one scene with one camera, which starts
  behind your shoulder with the bow across the sky and moves in among the drops. The standing figure is
  1.75 m tall, and the ground's shadow is cast by the same shapes, with the soft edge the Sun's half degree gives. How far in the
  camera is sets the dressing: the sky is turned down (to about a third of its brightness, close in)
  so that single drops show against it, and the far bow fades with it. Old links with `s=sky` open
  the Rain scale.
- Sunlight and rain are drawn so that they cannot be mistaken for each other. Sunlight is gold,
  slanted, and carries arrowheads that travel with the light. Rain is cool blue-white where it sends
  you nothing, falls straight down, and is drawn as a streak with its head down; a drop near enough
  to have a size on screen is drawn round, because drops are spheres. The streak is a drawing of
  motion, not the drop's shape. The panel carries a key.
- Time is slowed so the fall can be followed: the rain about 12 times, and the four marked drops
  about 95 times (against the 6.5 m/s of a 2 mm drop), each falling the whole height of the rain, so that one can be watched crossing the bow (a real drop would cross it in a few
  hundredths of a second). The readout gives both, computed from the speeds in `rain.js`.
- The near drops are coloured by what each sends to the standing figure, not to the camera, while
  the bow on the far rain is painted for the camera. From behind the figure the two nearly coincide;
  from the side they part, which is the point: a bow belongs to one pair of eyes. Near drops and far
  rain are drawn on one scale of brightness (`NEAR_GAIN` in `rain.js`).
- During a flight, both scenes are told how far it has gone (`R.zoom`), and nothing changes on a
  clock of its own. The Drop, Surface and Molecules scenes are light on a dark ground, so their light
  is added over the scene they sit in, and their own backdrop and framing (the block of water, the
  wire frame) arrive last. Those frames are drawing aids, not objects inside the drop.

The physics, all in `js/rainbows/optics.js`:

- Water is one Lorentz oscillator (bound electrons with a resonance near 101 nm), fitted to measured
  indices: `n² = 1 + Aλ²/(λ² − λ0²)`. It gives 1.3327 at 589 nm against a measured 1.3330. The same
  model sets the bending in the drop, the colours in the sky and the energy stored in the molecules.
- Rays through the drop carry Fresnel reflection and transmission for both polarisations. Of the
  sunlight on the whole face of the drop, about 7% reflects off the front, 88% leaves through the back,
  4% comes out after one reflection (96% of it vibrating along the bow) and 0.6% after two.
- The sky's brightness against angle is computed, not painted: rays over the whole face of the drop,
  for the outside reflection and one and two internal reflections, summed over the spectrum with
  CIE colour matching and blurred by the Sun's half-degree disc. The dark band and the brighter sky
  inside the bow fall out of it. Interference (supernumerary bows) is not modelled.
- At the surface the field is the exact plane-wave solution at a flat boundary, in a beam of finite
  width. The surface around it is the drop's own, a sphere of 1 mm radius drawn to scale: it runs to
  a horizon about 90 µm away and curves out of sight. Across the beam it is flat to about 20 nm.
- The Surface scale's words go by the view. With Particles (the view it opens in) they describe the
  dots: photons that reflect or pass with the Fresnel odds and travel at c/n. That view shows where
  the light goes and is a simplification; the text says so, and that the wave is the better model
  of why light turns at a surface. With Waves they describe the crests.
- Changing which crossing the Surface scale shows flies the camera out until the drop is in view,
  round the drop to the new crossing and back in. The camera stays upright in the drop's frame
  throughout, so each crossing is seen tilted the way it lies on the drop: the back wall with water
  on the left and air on the right, the leaving point from inside with air below.
- The rainbow ray meets the back of the drop at 40°, below the 48.6° critical angle. A ray inside a
  sphere always meets the wall at the angle it was refracted to on entry, so sunlight in a drop is
  never totally reflected. The Surface scale says so, and its angle slider stops short of the
  critical angle for light inside the water.
- The last scale draws one thing: the light's electric field entering the water, with two rows of
  water molecules beside it, each drawn as a dot for its nuclei and a disc for its electrons, which the field moves the opposite way. The magnetic field is a
  toggle, the energy split is folded away under "Where the wave's energy is", and the few percent
  of light that reflects is left out, which the panel says. Each molecule drawn stands for over a
  hundred layers of real ones.
- The Surface scale draws the drop cut open along the plane of the ray (`dropSkin` in
  `js/rainbows/stages/surface.js`): the half nearer the camera is taken away, so the surface is seen
  edge-on as a bright line with the water's blue cut face on one side and air on the other, and the
  beams bend at that line. It is a drawing aid and the panel says so: the light is a round beam on
  both sides of the cut. With Waves the crests are drawn in a thin slice through the middle of the
  beam, lying in the cut face: seen through the whole round beam at a slant, the crests in the water
  averaged away. From far off the cutting plane is out beyond the drop and closes in as the
  camera does (`cutAt`), and the Drop scale's sphere is cut by the same plane on the flight in.
- The Molecules panel carries two moving pictures drawn from the model, on the scene's clock, so
  Pause stops them. One shows a molecule's electrons (a disc) moved by the field of 700 nm and of 400 nm light; how
  much further they move than in a steady field of the same strength (2.1% and 6.8%) is drawn ten
  times too big, which the caption says. The other shows the wave falling behind the wave there
  would be with no water as each layer of molecules adds its own small wave a quarter of a cycle
  behind. Each layer drawn stands for about 220 real ones and delays the wave by exactly 220 times
  what one real layer does; reflection is left out.
- The last scale is the Surface scale's own patch of the drop seen from the same camera, closer:
  the flight between the two never turns, the drop's skin and blue water are drawn by the same
  shader code in both, and the water stays on the side it was on. The light drawn keeps the polarization set at the Surface scale; with its electric field across the
  plane of the bend (s), from that direction it swings mostly toward
  and away from you; drag to look along the surface and see it from the side. The last scale shows
  light going from air into water, which happens where the ray enters the drop: zooming in from the
  back wall or the way out flies round to the entering crossing first.
- Between the Drop and Surface scales the Drop scene draws the one ray the Surface scale follows,
  the rainbow ray of its colour, through the very spot the Surface scene sits on, and its other
  rays give way. Each colour's rainbow ray crosses the skin at its own place (red and violet are
  about 10 µm apart on a 1 mm drop), so the spot moves with the colour. Arriving from the Drop
  scale, the colour is the one that drop is sending to the eye where it sits in the bow.
- In the last scale the wave's energy is split into electric field, magnetic field, stretched
  molecules and moving electrons. Energy held in matter does not travel, which gives the energy
  velocity; nearer the ultraviolet resonance more is held, so violet is slower than red.

Simplifications: with Waves at Orbit, Rain and Drop, the crests are drawn far further apart than real
ones (6,690 km, 2.4 m and 0.4 mm against 550 nm), which the readout says; only the Surface and
Molecules scales draw them at their true spacing. Drops are spheres, air's index is taken as 1, and brightness is compressed so that
the 4% of light in the bow can be seen beside the 88% that escapes. A toggle spreads the colours 5×
for visibility; the angles and wavelengths shown stay real. It is off by default.

Code: `js/rainbows/gl.js` is a small WebGL2 engine (HDR targets, bloom, glowing lines and points,
full-screen ray shaders), `js/rainbows/main.js` holds state, cameras and controls, and each scale is a
module in `js/rainbows/stages/`. It needs WebGL2 and has no dependencies. On slow machines it draws
fewer pixels to keep the frame rate.

## Vesicle fusion

A second experience, at `vesicle/`: a real-time 3D model of a synaptic vesicle fusing with the
presynaptic membrane, drawn lipid by lipid and to scale in nanometres.

- **Fusion progress** starts with the vesicle's arrival: one fixed random walk, the same on every visit, with steps of
  the same size up, down and sideways, and the vesicle tumbles with everything it carries. Tethers on the active zone
  (Munc13 and RIM, drawn as rods with a flexible link, under 40 nm in all) bind it when it comes within reach, about
  16 nm above its docked place for a 42 nm vesicle, and the SNAREs pull it the last 12 nm. It then scrubs from a docked
  vesicle through SNARE zippering, which waits until calcium has bound, the hemifusion stalk, the opening and widening
  of the fusion pore, to full collapse into the membrane.
- **One clock.** The stages differ a thousand times in length, so the slider runs each at its own pace, and
  `js/vesicle/kinetics.js` gives the real time at each point: 60 µs from calcium to the pore (Sabatini and Regehr
  1996), 0.3 ms to the omega shape (the page's choice), 40 ms to flat. In that time glutamate (0.33 µm²/ms in the
  cleft), lipids (5.4 µm²/s) and the vesicle's proteins (0.2 µm²/s) each spread as far as their diffusion coefficient
  allows. Glutamate leaves through the pore no faster than the pore's width lets it, each molecule at its own random
  moment, so the lumen thins evenly. It spreads from the pore as a round cloud and has left the drawn patch before the
  vesicle flattens. A receptor lights only when the drawn molecules that bind it arrive (two each), and they come out
  of the cloud.
- The vesicle carries more than its fusion machinery: about 70 synaptobrevins, 15 synaptotagmins, 30 synaptophysins,
  10 glutamate transporters, 10 Rab3 and a proton pump, in the numbers counted on an average vesicle (Takamori et al.,
  2006), the same in both settings. Each kind is spread evenly around the vesicle. They spread into the cell membrane by their own random motion, far more slowly than
  its lipids, but each only once it fits: around a narrow neck the cytoplasm is a wedge a few nanometers high, so the
  small proteins leave soon after the pore opens, Rab3 later, and the proton pump, whose head stands 13 nm tall, only
  when the neck has opened to the vesicle's full width. A tagged synaptobrevin waits until the pore's lumen is wide
  enough for its tag. The fit is tested against the membrane shape in code (`gates` in `scene.js`); that the pump stays
  whole is a simplification. Shapes are schematic, and they are not counted as scatterers by the reflection camera.
- **Ions.** Each calcium channel lets in one ion a microsecond (0.3 pA) for 0.3 ms, and each open AMPA receptor passes
  sodium, of which about one ion in forty is drawn. Every ion has one path for the whole slider: in from the cleft, through its
  channel, and off into the cell (`ionAt` in `kinetics.js`). The first calcium ions bind synaptotagmin, five to each. From the
  Collapse stage on, the slider covers whole milliseconds in a frame, so ions are drawn slowed to the pace of the Release stage.
- The lipids lie as in a fluid: each is moved from an even spiral by a flow that keeps the packing, and by a step of its
  own (`stir` in `profile.js`). They hold still so that the picture does. Real lipids trade places about ten million times a second.
- The vesicles around ours are 38 to 48 nm across and carry the same proteins. The nearest have them drawn. Scenery in
  the way of the cutaway or the camera fades out.
- Microtubules, mitochondria and bundles of actin are smooth tubes (`tubeFS` in `shaders.js`), and single actin filaments
  are two strands of beads. They are laid so that none runs through a vesicle, a membrane or another tube
  (`buildScenery` and `buildCell` in `scene.js`). The cutaway cuts through them: a microtubule is hollow, a bundle is not.
- **Vesicle diameter** resizes the vesicle (and its glutamate load, at 150 mM).
- **Cutaway, orbit, tilt, distance** fly the camera; drag, pinch and scroll work too.
- Lipids keep the colour of the membrane they started in, so you can watch the two mix: the
  facing leaflets from hemifusion onward, the far leaflets only once the pore is open.

An **In vivo / In vitro** switch changes the setting. In vitro, the cell sits on a glass-bottom
dish over a TIRF microscope, and synaptobrevin carries two fluorescent proteins in a row on its
lumenal end, superecliptic pHluorin and an orange protein:

- A 488 nm laser hits the glass at an adjustable angle. Past the critical angle it reflects
  totally and leaves an evanescent field that decays exponentially with height
  (`d = λ / 4π√(n₁² sin²θ − n₂²)`); below it, the beam refracts into the cell and lights all of it.
  The field is drawn as a glow, as light falling on the molecules, and in cross-section on the
  cutaway faces with a ruler line at each multiple of the penetration depth.
- pHluorin is quenched at the vesicle's pH 5.5 (to 4% of its brightness outside) and lights up
  when the pore opens. 510 nm emission leaves in all directions.
- The orange protein is modelled on CyOFP1, whose Stokes shift is large enough for the same
  488 nm laser to excite it: emission peak 589 nm, pKa 5.5. It is treated as one acid group, lit
  fraction `1 / (1 + 10^(pKa − pH))`, which leaves it at 51% of its outside brightness in the
  vesicle. So it shows where a vesicle is before any pore opens (its light follows the
  evanescent field at the tags' height), and at the pore it only doubles while pHluorin rises
  25-fold. One of each per synaptobrevin, taken to be equally bright once both are lit.
- A dichroic mirror is assumed to send the two bands to separate halves of the sensor with no
  light from one protein landing in the other's half. The camera panel lays the two pictures
  back over each other, 510 nm drawn in green and 589 nm in orange (a spot lit in both comes out
  yellow), each with its own shot noise, and the trace has one line per band. The 589 nm blur
  is wider (202 nm against 175 nm), and wider again (237 nm) because the objective, focused for
  510 nm, is 162 nm out of focus at 589 nm in the page's model of its chromatic error.
- Not modelled: bleed between the bands, the two proteins' different bleaching and maturation,
  energy transfer between them (they sit a few nanometres apart, and pHluorin's emission overlaps
  the orange protein's absorption, so a real tandem tag would pass some of the green light's
  energy to the orange protein), and the time protons take to leave through a narrow pore.
- The distance slider runs from 40 nm out to 160 mm, so you can pull back through the cell, the
  0.17 mm coverslip and the immersion oil to the dish and the 100×, NA 1.49 objective, all to scale.
- A picture-in-picture camera view shows what the microscope records: each tag blurred to the
  diffraction limit, 65 nm pixels, shot noise, and a trace of brightness over the event.

- The laser footprint is tens of micrometres wide, so the whole underside of the cell is lit.
  A few hundred other vesicles sit near the glass; just under half fuse at their own moment
  before or after the one in focus, and all of them appear in the camera view.

Optics, bench geometry and the camera simulation are in `js/vesicle/vitro.js`.

An optional **Interference reflection camera** (a checkbox in vitro) adds a second, dye-free view
through the same objective:

- Light of one colour, 620 to 720 nm (630 nm by default), goes straight up through the objective.
  The 0.4% reflected where glass meets medium is the reference wave; membranes and the vesicle's
  watery interior scatter a far weaker wave back, with a phase of `4πnz/λ` set by their height.
  The camera records the two added together.
- The scattered wave is the first Born approximation integrated over the page's own membrane
  shape: lipid (index 1.48, 4 nm) and the vesicle interior (1.335, like the medium) against
  cytoplasm (1.36). For a flat film this is the Fresnel thin-film formula. The two terms have
  opposite signs, so contrast does not simply grow with vesicle size.
- A docked 42 nm vesicle comes out a little under 1% darker than the background at 630 nm, fading
  as it flattens; larger vesicles turn bright partway through the collapse. The camera panel shows
  a second column (field, magnified centre, contrast trace) in grey, ±3.5% of the background. Six other docked vesicles sit within 300 nm of ours and
  blur into one spot about 2% dark, which stays after ours has merged. **Subtract a frame from
  before the vesicle arrived** shows the change since that baseline instead (±1.5%, with the
  baseline's own shot noise carried along): vesicles already docked cancel, ours shows alone and
  fades to nothing as it merges. During the arrival the spot swings from bright to dark as the
  vesicle comes down through part of a fringe. The inference view still starts from a docked vesicle.
- The wavelength is longer than the laser's to stay clear of both emission bands (the slider
  starts at 620 nm, past the 589 nm band), not because long
  wavelengths resolve more: within the slider's range, shorter light gives a sharper, stronger spot.
- On the cutaway faces, beside the lines that mark each multiple of the evanescent depth, level
  lines in the reflection colour mark the heights where a small piece of membrane looks brightest
  (solid) and darkest (dotted) to the reflection camera, `λ/4n` apart.
- **One objective, two colours.** No lens focuses every colour at the same depth. The objective
  is modelled as an apochromat that is exact at 436, 546 and 656 nm and off by up to 100 nm in
  between (a cubic through the three lines; illustrative, not a maker's data), so at 630 nm it
  focuses 159 nm deeper than for the 510 nm fluorescence, the two agree near 670 nm, and by
  720 nm they are 541 nm apart. A **Focus on** control gives the focus to the fluorescence, the
  reflection, or halfway. The blur of each camera is then computed from the objective's pupil
  with the high-aperture defocus phase `k n Δz (√(1 − (ρ NA/n)²) − 1)`. For the reflection
  camera, which records amplitudes, defocus moves contrast from the centre of the spot into
  rings and can invert it; for the fluorescence camera it widens the blur by the fall in its
  peak (the Strehl ratio). The inference model uses the same blurs.
- Simplifications: each fusion site is a point for the reflection camera, the pupil is uniform
  and scalar (no polarisation), the reference light arrives at normal incidence, the fluorescence
  blur stays Gaussian, and lateral colour (a magnification difference of a few nanometres across
  this field) and wavelength-dependent spherical aberration are left out. The cell has no
  organelles or mottle of its own in the camera panel, which the panel says.

The model is in `js/vesicle/irm.js`.

A third setting, **Inference**, turns the problem around. It simulates a noisy 400 ms TIRF video
of one fusion event from hidden parameters, then infers them back with Bayes' rule, live:

- Six unknowns: the moment of arrival, the moment of fusion, vesicle diameter, number of tag
  copies, collapse time and the tags' diffusion coefficient, each with a prior (log-normal; flat
  for the fusion time; for the arrival, any time before the fusion).
- Until it arrives the vesicle hangs about 95 nm above its docked height, where the page's Arrival stage begins (for a 42 nm vesicle), and then it is docked: one step, not the wander and reeling-in of the
  3D view.
- The forward model gives the expected photons in every pixel of every frame of each band. The
  bands share every unknown and the evanescent field, and differ only in how much the acid dims
  them. Each band's likelihood is Poisson and the two add. A change of position moves both bands
  by the same factor; a pore moves the 510 nm band about 13 times more than the 589 nm band.
  An affine-invariant ensemble of 40 walkers samples the posterior in the browser.
- A second sampler is given the 510 nm band alone and drawn as green outlines. For the default
  event (42 nm, all frames seen, arrival truly at 40 ms) it puts the arrival between 10 and
  54 ms; with the 589 nm band the range is 36 to 43 ms. The second band also narrows collapse
  time (42–236 ms to 75–205 ms) and the pore width 40 ms after fusion (3–50 nm to 3–34 nm).
  It does little for vesicle diameter (32–63 nm to 40–68 nm): size shows only in how much dimmer
  the docked vesicle is than the flattened one, and a field 107 nm deep changes slowly over
  a vesicle's height.
- The video-time slider sets how many frames have been seen, so you can watch beliefs sharpen as
  evidence arrives: an orange step without a green one is the arrival, the green flash fixes
  the fusion time, the rise gives collapse time, the spreading gives diffusion. Vesicle size
  stays vague.
- Uncertainty is drawn three ways: density strips (prior in grey, posterior in gold, with a 90%
  range and the bits learned), a fan chart that turns into a forecast past the last frame seen,
  and in the 3D scene a gold band around the best-estimate vesicle that holds 90% of the plausible
  membrane shapes (brighter core: 50%). Everything shown is a running summary, eased over time,
  so it moves when the evidence changes and not with each step of the sampler. When a setting changes, the walkers start from the last belief; a new event starts them from the prior. Nothing they visit on the way in is kept, and until they arrive the numbers read "not ready yet".
- Laser power, frame time, laser angle and prior width are adjustable; "New event" draws a new
  hidden truth and "Show the true values" reveals it.

- A **pore width** chart shows the believed width of the fusion pore over the video, in
  nanometres. It is derived from each sample's fusion time, collapse time and vesicle size
  through the membrane shape; the model's pore opens at the moment of fusion and widens as the
  vesicle flattens, so there is no separate pore parameter.
- With the interference reflection camera on, its video is a further likelihood on the same six
  unknowns (Gaussian shot noise, 20,000 photoelectrons per pixel per millisecond). Every pixel
  has an unknown static brightness of its own, standing for the cell's fixed pattern, which is
  integrated out, so only changes over time count and a picture that stays the same tells
  nothing. The green outlines then show the two fluorescence bands without the reflection video,
  so the narrowing is visible. For the default event (42 nm, all frames seen) the 90% range for
  vesicle diameter goes from 40–68 nm to 41–43 nm, for collapse time from 75–205 ms to 79–92 ms,
  and for pore width 40 ms after fusion from 3–34 nm to 21–26 nm (630 nm, focus on the
  fluorescence). At 720 nm, where the reflection camera is 541 nm out of focus, the same three
  are 40–43 nm, 74–91 ms and 20–28 nm: the model knows its own blur, so defocus costs contrast,
  not truth.

A "How it works" button in that view opens a short summary of the mathematics (Bayes' rule, the
priors, the forward model, the Poisson likelihood, the sampler, and how to read the results).

The model and sampler are in `js/vesicle/infer.js`, the charts in `js/vesicle/inferui.js`.

Around the scene:

- The address bar tracks the view after `#` (`mode`, `p`, `size`, `angle`, `cut`, `orbit`, `tilt`,
  `dist`, `labels`, `irm`, `wl`, `focus`, `sub`, plus `t`, `power`, `frame`, `prior`, `seed`, `truth` in the inference view), so any state can be bookmarked or shared; there is also a copy-link button.
- On a desktop, hovering a label opens a short explanation with a Wikipedia link
  (text in `js/vesicle/info.js`).
- Hovering an entry in the colour key picks those molecules out and dims the rest; clicking holds it.

The membrane is a surface of revolution (sphere, toroidal neck, plane) whose two leaflets are
offset copies; clipping those offsets at the axis yields the stalk and the pore without special
cases. Lipids are placed by conserved area, so the vesicle's membrane flows out through the neck
as it flattens. See `js/vesicle/profile.js`. It needs WebGL2 and has no dependencies. If the frame
rate drops it draws fewer, larger lipids.

## Running it

It is a static site with no build step. Open `index.html` (the landing page) through any local
web server (ES modules will not load from `file://`), for example:

```
python3 -m http.server 8000
```

## Controller

Every page can be driven with an Xbox controller (so also with a Steam Deck, which shows up as one).
Nothing is added to a page until a controller connects.

| On the pad | What it does |
| --- | --- |
| Left stick, D-pad | Move a gold ring between the page's controls. On a slider, left and right change it: one notch, then faster the longer it is held. With nowhere to go, the panel scrolls. |
| A | Press the ringed control |
| B | Close what is open (the picture of the pad, a dialog, a picked node), else back to the landing page |
| Right stick | Rainbows, Vesicle fusion and Shoulder: turn the camera. Graph layout: pick out a node. Plasma globe: move the finger on the glass. Floating balls: pull the lower ball. Bottle on a plane: turn the view. Colored shadows: move the hand. |
| Triggers | Zoom, as hard as they are pressed (Rainbows, Vesicle fusion, Japanese maple, Engine, Jet engine, Plasma globe, Floating balls, Bottle on a plane, Colored shadows, Shoulder) |
| Bumpers | The scale, stage, challenge or step before and after |
| View | Show or hide a picture of the pad that says what each part does on this page |
| Menu | Back to the Deck, on a visit that started there |

- A press of A or a bumper gives a short, light rumble where the pad and the browser can; not with
  reduced motion.
- A visit "started at the Deck" when the address it came in by ends `?from=deck`. The site then
  remembers the page the browser says it came from, for as long as the tab is open, and Menu goes
  back to it from any page. Otherwise Menu does nothing and the picture leaves it unlit.
- The Optics workshop and Graph layout have no camera, and Japanese maple's, Engine's and Jet engine's are not turned by hand,
  so the right stick or the triggers do nothing there, and the picture says so by leaving them unlit.

`js/gamepad/gamepad.js` is the one module every page shares: it reads the pad each frame, moves the
ring by where the controls are on screen, and draws the picture. Each page hands it a short mapping
(look for `gamepad({` in its `main.js`) that calls the page's own camera, zoom and scale functions.
`css/gamepad.css` is loaded only once a pad connects. `node tests/gamepad/run.mjs` drives every page
with a simulated pad at 1280 × 800.

## On an iPad, with no network

The site can be added to the Home Screen and then opens with no network. In Safari, open the site,
tap Share, then Add to Home Screen. Open it once from the icon while online. After that every page
works offline.

- `js/pwa.js`, loaded by every page, registers `sw.js`. The service worker keeps a copy of every file
  of the site, and of the web fonts.
- Online, every file still comes from the network, so a deploy shows at once. The copy is used only
  when the network fails, or gives nothing for 4 seconds.
- The list of files and the version are written into `sw.js` at deploy time by `.github/sw.mjs`.
  A deploy that changes any file changes the version. The browser then fetches a complete new copy
  before it drops the old one.
- Graph layout's real ELK and TALA come from a CDN, and only when asked for. They work offline
  only after one use online.
- On `localhost` the service worker is not registered, so a local server always shows the files on
  disk. `node tests/pwa/run.mjs` serves on 127.0.0.1, opens every page online and then with the
  server stopped, and fails if a page loads a file that is not kept or does not work offline.

## Developing

`CLAUDE.md` holds the working rules for this repository. The main one: before changing any HTML,
CSS or client-side JavaScript, consult
[Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) and follow it where it
applies.

Rainbows has a test for the things a screenshot cannot show: a jump part-way along a slider
drag, a flash on one frame of a flight, a control that moves as it is pressed, a view that depends
on the route taken to it. `node tests/smooth/run.mjs` drives the page in headless Chromium with a
real pointer on a stepped clock, samples every frame, and writes a report with strips of the worst
frames to `tests/smooth/out/`. `tests/smooth/README.md` explains how it works and what it cannot
judge (how it feels on a real GPU, above all).

## Deploying

`.github/workflows/pages.yml` publishes the repository root to GitHub Pages on
every push to `main`. In the repository settings, set Pages → Source to
"GitHub Actions" once.

## Layout

- `index.html`, `css/home.css`, `js/home.js`: the landing page, one tile per experience in
  alphabetical order, each with a thumbnail (`img/thumbs/`, taken from the pages by
  `node tests/home/thumbs.mjs` with a local server running) and when it was started and last
  updated. Those dates come from git history: the Pages workflow runs `.github/dates.mjs` just
  before it uploads the site, which writes `dates.json` (published, never committed), and the page
  works out "5 hours ago" in the browser. Run the script by hand to see the dates locally;
  without the file the date lines stay hidden.
- `rainbows/index.html`, `css/rainbows.css`, `js/rainbows/`: Rainbows (`gl.js` engine, `optics.js` physics, `main.js` controls, `stages/*.js` one module per scale).
- `vesicle/index.html`, `css/vesicle.css`, `js/vesicle/*.js`: the vesicle fusion experience
  (`profile.js` geometry, `scene.js` molecules and drawing, `vitro.js` microscope, `shaders.js` GLSL,
  `main.js` controls).
- `maple/index.html`, `css/maple.css`, `js/maple/*.js`: Japanese maple (see its section below).
- `engine/index.html`, `css/engine.css`, `js/engine/*.js`: Engine (see its section below).
- `jet/index.html`, `css/jet.css`, `js/jet/*.js`: Jet engine (see its section below).
- `plasma/index.html`, `css/plasma.css`, `js/plasma/*.js`: Plasma globe (see its section below).
- `balls/index.html`, `css/balls.css`, `js/balls/*.js`: Floating balls (see its section below).
- `bottle/index.html`, `css/bottle.css`, `js/bottle/*.js`, `bottle/data/`: Bottle on a plane (see its section below).
- `shadows/index.html`, `css/shadows.css`, `js/shadows/*.js`, `shadows/data/`: Colored shadows (see its section below).
- `holo/index.html`, `css/holo.css`, `js/holo/*.js`, `holo/data/`: Holotheater (see its section below).
- `shoulder/index.html`, `css/shoulder.css`, `js/shoulder/*.js`, `shoulder/data/`: Shoulder (see its section below).
- `gears/index.html`, `css/gears.css`, `js/gears/*.js`: Gear fidget (see its section below).
- `sky/index.html`, `sky/beaches.html`, `css/sky.css`, `js/sky/*.js`, `sky/data/`: Sun, Earth and Moon, two pages (see their section below).
- `js/gamepad/`, `css/gamepad.css`: controller support, shared by every page (see Controller above).
- `css/slider.css`, `js/touch/slider.js`: every slider on every page. A finger can take hold anywhere on a
  slider's row (iPad Safari's own slider only grabs on its knob), a press away from the knob glides there, the
  knob grows while held, and a long press does not select text.
- `css/loading.css`, `js/loading/`: the loading screen on every page but the home page. It hides the controls until the
  first picture is drawn. The way back home stays, and if the page cannot load, the screen says so and offers to
  load it again. `start.js` loads the page's own code after the loading screen has been drawn, and `loaded.js`
  takes the screen away.
- `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `img/app/`, `.github/sw.mjs`: the Home Screen app
  and its offline copy, shared by every page (see On an iPad above).
- `drafts/`: review boards from each design round.
- `tests/vesicle/placement.mjs`: steps Vesicle fusion through every frame without a GPU and fails if a
  protein is on the wrong side of a membrane or pushed into one.
- `tests/ipad/run.mjs`: opens every page with touch at iPad sizes (upright, sideways, split view) and fails on
  anything off the screen or covered, a control smaller than a finger, cut-off text, or a page that stops zooming.
- `tests/touch/run.mjs`: works every slider on every page with a finger at an iPad size, and fails if a tap or
  a drag does not land where the finger is, the knob jumps, or a drag scrolls the panel.
- `tests/loading/run.mjs`: opens every page on a slow connection and fails if a control shows before the picture. It
  also stops the page's code, its data or WebGL, and fails if the page does not say what went wrong.
- `<page>/REALISM.md` (`engine/REALISM.md`, `rainbows/REALISM.md` and so on): the laws that page must obey and what
  each forces the picture to show, used and kept by the `realism-audit` skill (`.claude/skills/realism-audit/`).
  These notes are not part of the offline copy.
- `tests/audit/shots.mjs`: takes the frames for a realism audit from a shot list (one to start from for each page,
  `tests/audit/<page>.json`), one sheet per set, with an earlier run above the new one when asked.
- `v2/index.html`, `js/moved.js`: Rainbows was at `v2/`. An old link is sent on to `rainbows/`.
- `tests/smooth/`: the smooth-interaction tests for Rainbows (`run.mjs` drives the page, `inject.js` is the
  stepped clock and the probes, `scenarios.mjs` the gestures, `analyze.mjs` the checks and the report).

## Optics workshop

A game at `optics/`: build things that bend light on a bench where every ray is really traced.
Each challenge has a one-line task, one to three things to change (sliders, and a row of buttons
where the choice is a glass), and a goal measured from the trace. The challenges are taken in order: each is
locked until the ones before it are solved. A bar at the foot of the panel holds Previous and one
button for going on: Next, which becomes Submit while the goal is met and the challenge is not yet solved. Pressing it wins the challenge: the button becomes Next, and the
text under the bar becomes a note about what you just built and why it works. Nothing opens over the page.

| Challenge | You change | It teaches |
| --- | --- | --- |
| Burning glass | Where the lens sits, how strongly its faces curve | Focus and focal length |
| Make a picture | A hole or a lens in a plate, the size of the hole, where the screen sits | What a picture is: each point of a candle lighting its own point of a screen; pinhole against lens |
| Step back | How far away the candle is, where the screen sits | Light from a far-off point arrives as parallel rays and makes a spot one focal length behind the lens |
| Eyeglasses | The power of a spectacle lens in front of a nearsighted eye | Spreading lenses, dioptres |
| Camera lens | The shape of a 50 mm lens and its iris | Spherical aberration, and sharpness against brightness |
| Colour | The glass of a 100 mm lens, and its curve | Dispersion (wavelengths focusing apart), the Abbe number, index against curvature |
| Doublet | The curve of a crown lens, and the glass and back face of a lens cemented behind it, for a 50 mm lens with a 6 µm spot | The achromatic doublet: why it takes two glasses, and why the pair matters |
| Wide view | The bending of a lens and where its stop sits | Coma and field curvature off the axis (Wollaston's landscape lens) |
| Solar tower | The tilt of three heliostat mirrors | The law of reflection |

- The white knobs in the picture can be dragged with a mouse or a finger. Every setting is also a
  slider in the panel, so the whole game can be played from the keyboard. The iris and the mirrors
  move by a fixed small amount for each pixel of drag, so a thumb can set them finely.
- A bar that fills is named for what the player gains: "Sharpness" fills as the blur (the number
  beside it) shrinks, "Light on the screen" or "Brightness" as more light gets through. A value that has to land in a band,
  such as a focal length, is a marker on a scale with the band marked, not a bar. A slider moves the
  same way as the thing it moves in the picture.
- On a phone the bench is given only the height its shape needs and the panel takes the rest, so
  that every control is on screen when a challenge opens (the test checks this at 390 × 844 and at
  390 × 700). The magnified spot, or the eye chart, sits in a column beside the bench.
- Nothing moves unless you move it, with one exception: when the match lights it flares, with
  sparks, for four seconds and then the flame holds still. With reduced motion switched on it is
  simply alight. The flame is a drawing, not a model of combustion.
- A match that has burned stays charred until Start over. It can catch again, without the flash and the sparks.
- The solar tower's boiler glows by the light that lands on it, against the most the three mirrors can send it. It is dark
  metal with no light on it, then dull red, orange, yellow and white, so each mirror that finds it makes it visibly brighter.
  The colors are a drawing, not a temperature.
- Every part on a bench stands on a post that is clamped to a rail along the foot of the bench. (A face would hold the glasses. It is not drawn.) The rail and the posts are in the
  trace, so light stops at them. Light from far off comes in at the edge of the screen, and light that nothing stops leaves at the edge.
- The candle on the bench and the candle in the picture are the same drawing (`drawCandle` in `picture.js`). Its flame is
  about twelve times as bright as the brightest of its wax, so a badly blurred picture is mostly the flame's light.
- Beside the eye is an eye chart as that eye sees it. The chart is laid out at its true size on the
  retina (a 20/20 letter is five minutes of arc, 26 µm, tall; the eye turns angles into distances
  about the centre of the cornea's curve) and every point of it is spread into the spot the traced
  rays make there. The small change in image size that a spectacle lens causes is left out.
- Solved challenges are remembered in the browser (`localStorage`); the address bar tracks the
  challenge after `#`.

Code: `js/optics/trace.js` is the ray tracer, `glass.js` the refractive indices, `levels.js` the
challenges (their text, their scenes and their scoring), `spot.js` the spot one point of light makes, `scene.js` the night scene, `picture.js` the
candle and its picture, `chart.js` the eye chart, `main.js` the page. `css/optics.css` is the
stylesheet. `node tests/optics/run.mjs` plays every challenge in a real browser with a mouse, a
finger and the keyboard. `node tests/optics/layout.mjs` moves every slider through every value, on a
desktop and two phone sizes, and fails if anything in the panel or the bench changes place or size.
`node tests/optics/model.mjs` (no browser) checks the model against `optics/REALISM.md`;
`tests/optics/plays.mjs` holds the known solutions.

The physics:

- The tracer is exact in the plane: each ray meets each face (spherical, or the eye's conic) where it really is and bends
  by Snell's law. No thin-lens or small-angle approximation is made, so spherical aberration appears
  because it is in the geometry. Focal lengths shown are the thick-lens (lensmaker's) values.
- Glass indices come from the makers' Sellmeier fits, and Malitson's for fluorite. They give the
  catalogue values at 587.6 nm and the catalogue Abbe numbers: N-BK7 1.5168 and 64.2, F2 1.6200 and
  36.4, N-SF10 1.7283 and 28.5, CaF2 1.4338 and 95.0.
- The text keeps wavelength and colour apart: wavelength is a property of the light, colour is what
  we see. White light is a mix of many wavelengths; it is traced as three of them, 486 nm, 546 nm
  and 656 nm, each drawn in the colour we see it as (blue, green, red). In the two chromatic challenges the blur behind "Sharpness" is
  over the three together, equally weighted. The inset adds up fourteen wavelengths, 420 to 680 nm, each traced and each
  given the color that the CIE 1931 standard observer sees (`SPECTRUM` in `glass.js`), scaled so that together they are white.
- Where a color only says where the light came from (gold and pale blue in Picture, Far and Wide), rays that cross are not added up.
- The insets show a small night scene (white stars, a close pair, a lit window) as the sensor records
  it: each point is spread into the traced spot (`spot.js`), per wavelength in white light. Brightness is compressed.
  The spot includes the wave width (below). The Camera's inset dims with the iris, compressed in the same way.
- In the Wide view challenge the second bundle arrives 20° off the axis, so its spot is not round.
  Only the slice of that bundle in the plane of the picture is traced, each ray weighted equally,
  and its blur is measured about its own middle. That catches coma and field curvature; the error
  of the slice at right angles (astigmatism) and distortion are not counted. Its inset
  therefore smears the stars at the edge of the picture up and down only. The stop is f/11. The spectacle
  plastic is a two-term fit through CR-39's index and Abbe number. Air is taken as 1.
- For the lens challenges the light comes from a point on the axis, so the spot on the target is
  round. Each traced ray stands for a ring of light, and is weighted by its height in the beam.
  "Blur" is twice the root-mean-square radius of the spot. The traced spot and the diffraction width,
  1.24 × the wavelength × the f-number by the same measure, add as squares. The camera's sensor is placed where that
  is smallest.
- The eye is the textbook "reduced eye": one surface of radius 5.55 mm into a fluid of
  index 4/3, with a 3 mm pupil, made 23.45 mm long so that it is nearsighted. The surface flattens toward
  its edge (conic constant −0.52), which gives the average spherical aberration measured in real eyes. The key says that the
  one surface stands for both the cornea and the lens.

Simplifications, which the panel also states where they matter: one wavelength (550 nm) outside the
two chromatic challenges; light on the axis only outside Wide view; reflection losses at the glass
counted only in Picture; the Sun is a point, not a half-degree disc; the spectacle lens (40 mm across, 1.5 mm at its thinnest) is a meniscus whose front curve is the page's choice; the solar field is a flat slice with three mirrors. The
inset that magnifies the spot compresses brightness (a square root) so that a wide blur can still be
seen.

## Graph layout

A page at `dag/` that draws a directed graph two ways, one step at a time. A directed graph is a
set of nodes joined by arrows (edges).

Each method has an **Engine** switch. "Step by step" is code written for this page, so that every
step can be shown; it is not the real library, and the page says so. "Real ELK" and "Real TALA"
load the real engines and show what they give for the same graph:

- ELK is [elkjs](https://github.com/kieler/elkjs) 0.12.1 (ELK compiled to JavaScript, 1.6 MB).
  Groups become nested nodes with `hierarchyHandling: INCLUDE_CHILDREN`. The settings map onto
  ELK's own options (`js/dag/real.js`); with Real ELK the slider is named "Sorting effort" and sets
  `elk.layered.thoroughness`. "Seconds" is the layout alone, without the download or the engine's start.
- TALA is inside D2's WebAssembly build, [@d2lang/d2](https://www.npmjs.com/package/@d2lang/d2)
  0.1.34 (11 MB). The graph is written out as D2 text with each group as a container. Seed and
  Tries become `tala-seeds`. It runs in a worker; on the 55-node file it takes about 7 s for each
  seed.

Both come from jsDelivr, pinned to those versions, and only when the switch is pressed. This is the
site's one outside dependency, and the page's Content-Security-Policy allows that host, WebAssembly
and a blob worker for it. The engines give only a finished layout, so in that mode there are two
steps, the input and the result. The nodes and edges are still drawn by this page.

**Layered** follows the five phases of ELK Layered (the Sugiyama method), written again here in
`js/dag/layered.js`. It is not ELK's code, and where a phase is simpler than ELK's it is listed below.

| Step | What happens | Settings |
| --- | --- | --- |
| Turn | Edges are turned round until no cycle is left | Greedy (Eades, Lin and Smyth), depth first, or every edge that points to an earlier node in the file. Greedy leaves an edge that is on no cycle alone. With Boxes, an edge between boxes is turned when the boxes form a cycle |
| Layers | Each node gets a layer after every node that points to it | Longest path; short edges; at most a set number of nodes in a layer |
| Sort | Each layer is sorted by the average place of its neighbours, back and forth | Number of passes, 0 to 10 |
| Align | Nodes slide along their layer until joined nodes line up | Space between nodes and between layers |
| Route | Edges are drawn through the points that hold their place in each layer. A straight edge crosses a layer upright at its dot | Right angles, straight, or curved |

- "Short edges" is a local search that moves a node towards the side where it has more edges. ELK
  finds the true shortest total with the network simplex method; this can stop short of it.
- "Width limit" fills layers in file order and sends a node one layer further when a layer is full.
  ELK's bounded-width layering is Coffman and Graham's.
- Sorting uses the barycentre rule only and keeps the best ordering seen. ELK adds a greedy switch
  and random restarts.
- Align is an isotonic regression per layer towards the average of the neighbours. ELK's default is
  Brandes and Köpf.
- Groups: with "Boxes", each group is laid out by itself and becomes a box, the boxes are laid out
  as if each were one large node, and edges between boxes are routed last around the nodes with
  the same A* router the search uses (always at right angles). ELK does this in one pass
  (`hierarchyHandling: INCLUDE_CHILDREN`), where edges between boxes also shape the layers inside
  them; this two-level version cannot, so it crosses more edges than ELK would. "Colour only"
  ignores the groups when placing nodes.
- Connected pieces are laid out one at a time and packed in rows; nodes with no edge go in one block.

**Search** stands in for TALA, D2's layout engine, in `js/dag/search.js`. It is not TALA's code
and not its algorithm. TALA was closed source until September 2026 and is now open source
(MPL-2.0, shipped inside D2 from v0.9.0); this page was written from its makers' description, not
from that source. It shares the outline: TALA is not tied to layers, treats containers as
first-class, draws edges at right angles, and runs several seeds (3 by default) and keeps the
layout that scores best. Here
each group is a box, nodes sit on a grid inside their box and boxes on a grid of their own. A try
starts from a random arrangement and swaps two nodes or two boxes, keeping the swap when the
score drops (simulated annealing: early on, some swaps that raise it are kept too). The score adds
edge length, bends, crossings and edges that point against the chosen direction. Several seeds are
tried, each shown as a small picture with its score, and the lowest is kept. Edges are then routed
with an A* search over lines laid through and beside the nodes. 
What the real TALA does that this does not, from its source (`d2layouts/d2talalayout` in D2, about
64 000 lines of Go): each seed first discovers structure in the graph (sequences, hubs, clusters,
trees, and layered parts ranked by network simplex), then places nodes and refines the placement
(swaps, transposes, gap normalisation, cluster optimisation, symmetry balancing, equal spacing),
packs disconnected parts, routes edges over an orthogonal visibility graph with channel nudging,
places labels, and scores the finished layout; the lowest penalty wins, then the smallest area.
None of the structure discovery, symmetry, label placement or per-container direction is here.

The numbers in the panel are measured from the lines as drawn (`measure` in `js/dag/common.js`):
two edges cross once where one passes from one side of the other to the other side, and edge length is in
node widths, border to border, at every step. Before Route, a straight edge that passes a node is drawn over it.

The first sample is `dag/graphs/anonymous-topology.yaml`, copied from the `lg` repository: 55 nodes
in 9 groups. Of its 65 edges, 2 repeat an earlier one and 1 joins a node to itself; those are left
out of the layout, and the self edge is drawn as a small loop on its node. `parseTopology` in
`js/dag/graphs.js` reads only that file's shape, not YAML in general. The other samples are small
graphs that each show one thing: a shortcut edge, a fan, cycles, a tangle, a tree, three groups.

**Edge labels.** The "Edge labels" switch gives every edge the label "source to target". The real
engines place labels as part of the layout: ELK is told each label's size and makes room for it
beside its edge; TALA (through D2, at font size 10) picks a position along each route, and the page
turns that position into coordinates the way D2's `lib/label` does. The page's own step-by-step
layouts do not place labels: each is put at the middle of its finished edge and left there. The
panel counts "Labels covered", the labels that lie over a node or over another label
(`labelsCovered` in `js/dag/common.js`). On the 55-node file that is 0 for both real engines and
23 and 39 for the page's own two layouts. A label's text and a node's name are drawn at every size.

Under each method the panel links to its background and source:
[layered graph drawing](https://en.wikipedia.org/wiki/Layered_graph_drawing),
the [ELK Layered reference](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html),
[ELK](https://github.com/eclipse-elk/elk) and [elkjs](https://github.com/kieler/elkjs);
[TALA in the D2 docs](https://d2lang.com/tour/tala), the
[announcement that it is open source](https://d2lang.com/blog/tala-is-open-source/) and
[its source](https://github.com/d2lang/d2/tree/master/d2layouts/d2talalayout).

Hovering or tapping a node, or the arrow keys with the drawing focused, picks out the node and its
edges. The address after `#` holds the graph, the method, the step and every setting.

Code: `layered.js` and `search.js` are the two layouts, `route.js` the right-angle router, `common.js` the shared measurements and
seeded random number, `graphs.js` the samples, `main.js` the page. `css/dag.css` is the stylesheet.
`node tests/dag/run.mjs` checks the layouts' rules without a browser; `node tests/dag/page.mjs`
presses every control in a real one.

## Japanese maple

A page at `maple/`: one leaf of a Japanese maple (*Acer palmatum*) from the day its bud opens to the
day it falls, at every scale from the whole tree down to its pigment molecules. Two sliders drive it.

- **Zoom** is continuous, with five named stops: Tree (the view is about 5.5 m tall),
  Leaf (16 cm), Tissue (0.16 mm), Cells (56 µm) and Molecules (4 nm). The whole page is one 3D
  model, drawn with WebGL, and the zoom is one camera closing on one point of it. Nothing is ever
  faded in or swapped for another picture: the tree, the leaf, its cells and their molecules are all
  there at once, each at its true size, and come into view only by getting bigger. The followed leaf
  hangs at the end of a low twig. It is cut straight across, through the middle lobe and the two beside it: as the zoom goes in from
  Leaf, the piece beyond the cut slides aside (the cut is shown being made, and the line it is made along is marked in white from the Leaf scale on), and the camera goes
  into the gap and looks at the cut face, facing out from the tree so that only lawn is behind it: the leaf's layers of cells, then one
  tall cell, then the face of one stack of membrane inside one of its chloroplasts (or the water
  of its vacuole). A white ring marks the point each scale zooms into (the leaf on the tree, the
  cut on the leaf, the cell in the wall, the spot in the cell), and the Zoom slider has a tick
  and a name at each stop. The scale bar at the top right is measured at the point looked at. The
  size of the view is one smooth curve along the slider (no change of pace at a stop), a flight to
  a stop eases in and out and keeps its speed if another stop is pressed on the way, and things
  smaller than a pixel show only as their share of it, so nothing is switched on at a zoom level.
  The mouse wheel zooms too (one notch is the same change of scale everywhere), and so do two fingers
  on the picture: spreading them zooms in, about one scale for a full spread, and the Zoom slider
  moves with them. An arrow key moves
  the Zoom slider a twentieth of a scale and the Season slider five thousandths of the year.
- **Season** runs from 25 March to 31 December, with a Play button. The date and the zoom never
  move together: while the zoom is moving the year waits, then goes on. Summer, when little changes,
  takes less of the slider than autumn. The date is shown, and the day length for it at 35° N
  (sunrise to sunset as an almanac gives them: the top of the Sun's disc at the horizon, with the
  bending of light by the air).
- At Cells and Molecules, **Zoom into** chooses between a chloroplast and the vacuole of the same
  cell, because the pigments live in different places: chlorophyll and carotenoids in the
  chloroplast's membranes, anthocyanin dissolved in the vacuole's water.

What the page shows, and where each part comes from (`js/maple/model.js` unless noted):

- **Each leaf has its own timetable.** It stops renewing chlorophyll on a day between 18 November
  and 1 December, earlier the more sun it gets; it makes anthocyanin in proportion to the sun it
  gets (a leaf needs light and sugar to make it); it falls 17 to 25 days later. So the crown turns
  from the outside in, red outside and yellow or orange within. The followed leaf is in full sun and
  is the last to fall. The dates follow the Japan Meteorological Agency's normals for *Acer palmatum*
  at Kyoto (1991 to 2020): the crown is about 90% turned on 5 to 6 December and 80% bare on 18 December.
- **Four curves per leaf**: chlorophyll (built up over about six weeks in spring, gone within 23
  days in autumn), carotenoids (55% remain at leaf fall), anthocyanin, and how far the separation
  layer has cut through the foot of the stalk. The panel's bars show them for the followed leaf.
- **Colour is computed, not painted.** Each pigment has an absorption band (a few Gaussians placed
  on the bands measured in leaves: chlorophyll near 440 and 675 nm, carotenoids 425 to 480 nm,
  cyanidin 3-glucoside near 530 nm). The light that comes back from a leaf is `exp(−absorbance)`
  at each wavelength, and its colour on screen is that spectrum weighted by the CIE 1931 colour
  matching functions (the fit of Wyman, Sloan and Shirley, 2013), under light equal at every
  wavelength. The panel's small chart shows the same numbers: the share of each wavelength that
  comes back, over what each pigment absorbs. The colour's name in its caption is taken from the
  computed hue.
- **A leaf in daylight** (Tree and Leaf) is lit by its measured kind of numbers (`leafSpectra`): of the light that falls on
  one side, a share comes back and a share comes out of the other side. A full green leaf sends back about 14% at 550 nm and
  lets about 13% through; a pale yellow one takes in about 15% there and one full of anthocyanin about 95%, as measured
  (Merzlyak et al. 2008, *J. Exp. Bot.* 59: 3903–3911). So a leaf with the Sun behind it glows, and leaves, bark, lawn and
  woods are all drawn in one light, at one exposure.
- **Tissue** is the leaf's thickness (0.14 mm here): an upper skin of clear cells, a row of tall
  cells packed with chloroplasts (the palisade layer), loose cells with air between (the spongy
  layer), a lower skin with pores (stomata), and a small vein cut across with its water-carrying
  cells above and sugar-carrying cells below. Skin cells fit together with no gaps (`skinCells` in `world.js`). Every
  loose cell touches others that hold it to the tall cells, the lower skin or the vein (`loosePlaces`), with about half of the layer
  left as air. The pipes of the vein are open where the cut goes through them. The tall cells make all of the anthocyanin share
  shown in the panel and the loose cells a fifth of it, so the leaf reddens from its upper side;
  cells within 75 µm of the vein run up to 7.5 days behind the rest, so green lasts longest there.
  Both numbers are illustrative.
- **Sunlight in the leaf** (Tissue and Cells, with **Light arriving** switched on): dots of light
    of single wavelengths fall down through the cut leaf (`light.js`). Each dot sets out with a lot
  drawn for how far it gets. As it reaches the tall cells and then the loose cells, the pigments of
  the date shown decide whether it is taken in there and by which pigment, with the chances the
  model gives that wavelength (`thickness` in `model.js`, the same numbers the leaf's colour is
  computed from): chlorophyll and carotenoids take it at a chloroplast, anthocyanin in a vacuole,
  each with a flash. Each dot falls along a line that passes through chloroplasts drawn in both
  layers, so the flash is always inside one. So when the date changes, a dot keeps an old fate for at most the time it
  takes to cross one layer. How many dots fall goes with the light on the leaf (`lightAt`): in
  December about a sixth as many as in June. So in summer the dots we see as blue and red stop
  in the tall cells and many of those we see as green go on and out underneath; in a red leaf the
  dots we see as green stop in the vacuoles and those we see as red pass. The panel prints the model's shares at 450, 550 and 675 nm.
- **The Sun** stands where it does at 4 PM Japan Standard Time at Kyoto (35° N, 135.75° E) on each
  date (`sunAt` in `model.js`, the NOAA solar position formulas, with the equation of time): about
  37° up at midsummer and about 7.5° up on 18 December. 4 PM is the latest whole hour at which the
  Sun is still up through the leaf fall, so it never sets on this page. The light on a level leaf
  (`lightAt`) is the direct beam, 1.353 kW/m² × 0.7^(AM^0.678) (Meinel and Meinel 1976, as given by
  PVEducation) with the air mass AM of Kasten and Young (1989), plus the sky's light, and never less than twilight
  gives (about 400 lux at sunset, 3.4 lux at the end of civil twilight). How much of that beam comes through, and how large
  the sky's share is, are set month by month from NASA's clear-sky record for Kyoto (POWER, about 4 PM, 2015 to 2024): in
  hazy June the beam is a third weaker than in clean air and the sky gives 0.31 of it; in December, 0.12. After sunset only the sky's light would be left: no lit side, no glint, no shadow.
  The view is to the north, so the afternoon Sun is on the left and the followed leaf, on that side of the crown, is in the
  Sun at 4 PM on every date (the test checks that no leaf or limb stands in the way). The park and the tree are drawn in
  linear light: the beam, reddened by the air it crosses (`beamRGB`, Rayleigh's law), the blue light of the sky, and light
  sent up by the lawn. The eye sets itself to the light, so the picture's exposure makes up for most of the change through
  the year, not all of it: summer stays the bright part. The number of dots of light goes with the light itself. The panel
  prints the Sun's height. The sky stays day-blue until the Sun is near the horizon, yellowed near a low Sun.
- **Shadows** are worked out from the tree itself, each time the date changes: a picture of the tree as the Sun sees it gives the
  shadows of leaves and limbs on each other, and a second one, in four bands of height, gives the shadow on the lawn. The Sun's disc
  is half a degree wide, so the shadow of a leaf high up is blurred more than that of the trunk. A shadow takes away only the
  direct light. Leaves deep in the crown also see less of the sky (`shelter` in `tree.js`).
- **The lawn, the woods and the bark** are drawn patterns. The grass is lit as blades that stand every way, not as a flat sheet
  (the Lommel-Seeliger law). The trees round the park, 260 m off, and the hills at 2 and 7 km fade toward the sky's color as clear air
  with 20 km visibility makes them. Close to the followed leaf the lawn behind it is out of focus, as it is for an eye.
- **Cells**: tall cells seen from the side. The vacuole fills about four fifths of each (as
  in grown leaf cells: Winter, Robinson and Heldt 1994) and presses the
  chloroplasts into a thin layer along the wall. In autumn the stacks of membrane inside each chloroplast go and drops of fat
  take their place (in the followed cell they are drawn one by one), the chloroplasts shrink and
  turn yellow, and the vacuole turns crimson.
- **Molecules** are built atom by atom to scale (a carbon to carbon bond is 0.14 nm): chlorophyll
  *a* (the ring, its magnesium atom, the 20-carbon tail) and β-carotene lifted onto the face of the membrane,
  whose bumps are the heads of its fat molecules; cyanidin 3-glucoside in the vacuole. The bonds
  that glow are the row or ring of alternating double and single bonds whose shared electrons
  take in visible light. With **Light arriving** switched on, dots of light of single wavelengths
  (each drawn in the colour we see that wavelength as) fall on the molecules; whether a molecule
  takes one in is decided by its pigment's absorption band at that wavelength, the same band the
  leaf colour is computed from, and a molecule that takes one in flashes. So chlorophyll takes in
  most of the dots at the wavelengths we see as blue and red and fewest near 550 nm, which is why
  a leaf full of it looks green. As a pigment's
  share falls, its molecules go one at a time.
- **Try it: double bonds in a row** (panel, at Molecules) shows why. It steps through five real
  carotenoids that the plant makes one from the next: phytoene (3 double bonds in a row, absorbs
  most strongly near 286 nm), phytofluene (5, 348 nm), ζ-carotene (7, 400 nm), neurosporene (9,
  440 nm) and lycopene (11, 472 nm). The longer the row, the longer the wavelength taken in; the
  first two absorb only ultraviolet and have no colour. The swatch is computed with the same
  colour code as the leaves, from white light passed through the pigment. The peak wavelengths
  are measured values (in solution, to a few nanometres); the three-peaked shape of each band is
  the leaf's carotenoid band moved to that peak.
- **The foot of the stalk**, a diagram in the panel at the Leaf scale once the cut has begun: cork
  forms on the twig side, the separation layer comes apart from the outside in, the vein breaks last.

Simplified or exaggerated, and said so on the page:

- Dates follow the normals for Kyoto; pigment amounts are smooth curves with the right order and rough
  durations, shown as shares of the leaf's own summer amount (anthocyanin: of its peak), not
  measurements. Absorption bands are illustrative fits.
- The tree has about 7,600 leaves; a real one this size carries several times more. Leaves near
  the followed leaf's face and behind it are left out so that it can be seen and seen through.
- From Cells to Molecules the falling light is drawn at three more sizes of dot, each a tenth of the
  one before, so that some are in view at every zoom; these fall straight through without being
  taken in.
- The dots of sunlight in the leaf fall straight down, far slower than light, as many at every
  wavelength from 400 to 700 nm (not the mix in real sunlight). A real leaf also scatters light about inside itself, which lets it take in
  more of the light we see as green than is drawn (about three quarters of it in summer) and sends some back out
  of its upper side; neither is drawn. The split of each pigment between the tall and the loose
  cells (70% of the chloroplast pigments and 83% of the anthocyanin in the tall cells) is illustrative.
- The sky is always clear. How far the picture's exposure follows the light is the picture's own choice. A leaf's light is still
  computed from its pigments, then lit by a Sun that is redder when it is low.
- Light that goes from leaf to leaf inside the crown is a rough estimate, and the trees round the park cast no shadow on the lawn.
- A fall takes seconds; it is spread over two and a half days of the slider so that it can be seen.
  Fallen leaves keep their colour (real ones brown within days).
- A young leaf's cells are drawn smaller: the cut face and its cells are sized by the square root of
  the leaf's size, and the Tissue and Cells views close in by as much (the scale bar stays true).
  Chloroplasts and molecules inside are not resized.
- Inside the vacuole the sap is drawn hazy, grey while it is clear and red once it holds
  anthocyanin. The haze hides the cell round it within a few micrometres, and molecules beyond a
  hundred or so nanometres. Real cell sap is far clearer; without this the view
  would not change as the zoom goes from micrometres to nanometres.
- Fallen leaves rest on the tips of their lobes, level; real ones lie anyhow.
- A leaf comes out of its bud folded like a fan (the middle lobe flat, every other lobe creased along its middle vein with its
  upper side inward, the lobes close together, the blade hanging) and opens flat as it grows. The fold is a simple one: the
  same angle on every lobe but the middle one, and every leaf of the tree as far open as the followed one. A real
  leaf's cells are still dividing and have few air spaces then; here they are the grown leaf's
  cells, smaller.
- The followed leaf is turned toward the afternoon Sun so that it is lit as the outside of the
  crown is, and the close-ups look down the slope of its blade, away from the tree. The brightest
  light is eased down rather than cut off at the screen's brightest, so a sunlit leaf is drawn
  less bright against a shaded one than it is.
- Inside the leaf the cells are shaded by light that comes down through the upper skin, bent as it enters (Snell's law), and by
  some from the viewer's side, since the cut face is open.
- The cut across the leaf is the picture's own device; no real leaf is cut. Cells are built for
  0.9 mm of the cut face round the marked spot. The rest of the face shows a picture of those same
  cells, taken square on and repeated every 0.9 mm along the cut, so a vein comes round more often
  there than veins are really spaced. The leaf's surface (veins down to the finest net, the fields between them, their relief)
  is a drawn pattern, not a measured one. The cells are a model: regular shapes,
  whole at the cut where real ones would be sliced open, and only their walls, chloroplasts and
  vacuoles are drawn. Only the followed cell's chloroplasts have their membrane stacks drawn; the
  rest carry dark dots in their place. In the followed chloroplast a few single sheets of membrane
  run from the followed stack toward its neighbours; a real one has many more, winding round
  every stack.
- Molecules are flat, without hydrogen atoms, and chlorophyll's side groups are stubs (one of its
  five oxygen atoms is drawn). Real pigments sit inside the membrane, held by proteins; here the
  proteins are plain mounds 10 to 15 nm across (real ones are of several kinds and far more
  crowded), and the pigments are lifted onto the membrane's face and spread evenly over it so that
  they can be seen. The mounds go as the chlorophyll goes. The membrane's fat molecules have no colour of their own;
    they are tinted with a little of the colour the pigments give the whole membrane. Water, and the sugars and salts dissolved in the vacuole's water, are left out. The membrane stays to the end of the year at this scale, though in a
  real cell it is taken apart and the remaining carotenoids end up in drops of fat. In the chain
  slider's drawing, double bonds outside the row are not drawn. Only the 63 molecules nearest the middle are built
  atom by atom; those further off are flat outlines. One molecule has no colour: each is drawn in
  the colour its pigment has in bulk, and in the vacuole the atoms are drawn pale and dark red so
  that they show against the red water. Anthocyanin is drawn a few times more crowded than it is
  in a deep red cell (about 18 mM here; a red leaf's vacuoles hold several mM) at the middle of the view, and thinner
  further out; beyond 15 nm the molecules are outlines of their three rings, out to a quarter of a
  micrometre and no further. The water's colour is drawn hiding them only from the nearest thing
  drawn onward, not from the eye. The dots of light move far slower than
  light, and one dot stands for a little light of one wavelength. When chlorophyll is broken down
  the caption gives the enzymes' order (magnesium out, tail off, ring opened); the picture only
  takes each molecule away in its turn.

It is WebGL2 written by hand, with no dependencies. Places are worked out in 64-bit numbers and
each group of things (tree, leaf, cells, molecules) is handed to the graphics card relative to the
camera, which is what lets one model span from metres to a tenth of a nanometre. Nothing moves
unless the year is playing, a zoom is in flight or light is arriving; with reduced motion the year
does not start by itself, zooms are immediate and the light is off until switched on. If the
graphics context is lost the page loads itself again at the same zoom and date.

Code: `model.js` the calendar, pigments and colour; `tree.js` the tree in 3D, each leaf's timetable
and the leaf outline; `world.js` everything that is drawn, from the hills to the atoms; `shaders.js`
the shaders; `molecules.js` the three pigments' skeletons; `gl.js` small WebGL helpers, vectors and
rotations; `figs.js` the panel pictures; `main.js` the camera and controls. `css/maple.css` is the
stylesheet.
`node tests/maple/model.mjs` checks the model without a browser; `node tests/maple/page.mjs` presses
every control in a real one and steps both sliders end to end looking for jumps.

## Engine

A page at `engine/`: a gasoline car engine, from the car on the road down to the molecules in the
flame. Two controls drive it, as on the maple page.

- **Zoom** is continuous, with five named stops: Car (the view is about 5 m wide), Engine (0.7 m),
  Cylinder (0.3 m), Flame (0.13 m) and Molecules (8 nm). The page is one 3D model. Between stops the
  camera moves, and no picture is swapped for another. Four cuts open the model as the zoom goes in,
  each a straight plane whose face is drawn pale and hatched. A cut piece does not move: it fades away
  where it is, so that the only things that move on the page are the things that move in an engine. The
  pieces are the hood and near fender (with the near front wheel); the near half of the engine block
  and its cover; and the end slice of the engine at cylinder 4, cut through the middle of its nearer
  pair of valves; and, between Cylinder and Flame, the slab from there to just in front of cylinder 4's spark plug. Each cut takes the gas with the metal, in every cylinder. Moving parts (pistons, rods, crankshaft, camshafts, valves, spark plug, injector) are
  never cut.
- **One cycle** is the crank angle of cylinder 4, from 0° to 720° (two turns of the crankshaft, four
  strokes), with a Play button. Time is slower the further in the zoom is: slowed 60, 60, 600,
  6,000 and 60,000 times at the five stops. At the Car a **Real speed** button runs the engine as it is,
  20 cycles a second; the page does not open that way, because at that speed the dial, the stroke names
  and the pressure marker only flicker. At Flame, Play loops over the burn (325° to 402°); at
  Molecules, over the few degrees in which the flame front passes the spot looked at. The zoom and the
  crank angle never move together: while the zoom moves, the engine waits.
- **Labels** with leader lines are on the picture at the Engine, Cylinder, Flame and Molecules stops
  (none at Car). They are DOM elements placed from 3D points of the model, each shown only near its
  stop, and each term has a line of explanation under it the first time it appears.
- The panel gives the stroke in words, three numbers, and a chart of the pressure in cylinder 4
  through the cycle with the present moment marked. At Molecules it also gives the reaction,
  2 C₈H₁₈ + 25 O₂ → 16 CO₂ + 18 H₂O.

The engine (`js/engine/model.js`): four cylinders in a row, 2.0 liters (bore 84 mm, stroke 90 mm,
connecting rod 145 mm), compression ratio 10.5 to 1 from the drawn geometry, two camshafts above four
valves per cylinder, fuel sprayed straight into the cylinder. Burning order 1, 3, 4, 2. The intake
valve opens 10° before the top and closes 40° after the bottom; the exhaust valve opens 50° before
the bottom and closes 10° after the top; both lift 9 mm. The spark is 25° before the top and lasts 1.5 thousandths of a second (22° of
crank): a breakdown, then a dimmer glow while the coil empties. The car
cruises at 60 mph with the crankshaft at 2,400 turns a minute, so 1° of crank takes 69 millionths of
a second. The tires (0.68 m across) roll, so their five spokes turn 12.5 times a second; where they
turn too far in one frame to follow, they are drawn blurred.

What is computed, not typed:

- Piston height from the crank angle, crank throw and rod length. Valve lift from the timing above;
  the camshafts' bumps are drawn from the same lift curve, at half the crankshaft's speed.
- Pressure and temperature, in half-degree steps: intake at half an atmosphere (a light load, with the
  throttle mostly shut), compression of the trapped gas without heat exchange, a burn that releases the
  fuel's heat along an S-shaped curve from the spark over about 60°, expansion, and, while a valve is open, flow through the ring between its head and its seat, from the higher pressure to the lower and no faster than sound, with the pressure following from the gas that is left. At the top, with both valves a little open, some burned gas goes back into the intake port and comes in again. The peak is about 24 atmospheres, 14° after the top. The air in the intake pipe is at 320 K; mixed with the burned gas left from the last cycle (6% of the charge), the charge is at 383 K when the intake valve shuts.
  Seventy-two percent of the fuel's heat is kept in the gas; the rest is taken as lost to the walls.
- How the gas moves (`js/engine/flow.js`). Each dot of gas is followed the whole way: in along the
  intake pipe (air) or out of the injector's tip (fuel), past the intake valves, through compression and the burn, out past the exhaust valves
  and down the exhaust pipe. No dot is made or lost on the way, so the number of dots in the cylinder
  at each crank angle is the mass of gas the model has there, to within a few percent: about a quarter
  of the burned gas rushes out by its own pressure when the exhaust valve opens, before the piston
  starts back up, and the rising piston pushes out most of the rest. While a valve is open the gas under
  the cylinder head moves as a flow without swirl (a potential flow), worked out on a grid of
  1.75 mm cells when the page loads; below the head it moves with the piston; with both valves shut it
  is squeezed evenly. A dot of fuel leaves the injector's tip at its moment in the spray (70° to 95°) and flies out
  along the cone, slowing as it drags air along (from about 100 m/s, 62 mm at most); 30° later it goes where the gas
  goes, and drifts its own way through the evenly spread gas until 310°, which stands for
  the turbulent mixing that is not modeled. So the fuel and the burned gas left from the last cycle end up all through the charge, the fuel reaches the spot the Molecules stop looks at only at 268°, and every dot leaves by the exhaust pipe in the end. While the flame spreads, the burned gas is as many times thinner than
  the gas ahead of it as it is hotter (about 2.7 times, from the model's two temperatures, at the same pressure).
  The dots are moved sideways out from the cylinder's axis, where the plug is: along each line out from the axis
  at one height, the burned gas fills the stretch inside the flame's sphere and the unburned gas is squeezed into
  the rest. The burned gas glows faintly, so the dots in it can be seen. The dots' paths are worked out once, in a few seconds after the page opens,
  and the picture at any angle is read from them, so it is the same however that angle was reached.
- The flame front's distance from the plug: the ball about the plug that holds the burned share of the mass, in the chamber's own shape, so that the pressure, the front and the dots agree. It sets where the glow is drawn and when the spot the
  Molecules stop looks at burns. That spot is 13 mm from the plug, so it burns about 8° before the
  piston reaches the top, while the cycle dial is still in Compression. The captions and the line
  above them say so, and a pale arc on the cycle dial marks the burn, from the spark (25° before
  the top) until the front has crossed the cylinder (34° after it).
- The cycle is a dial, because it repeats. Its hand goes around once for the four strokes: two turns
  of the crankshaft, one of a camshaft. Intake starts at 12 o'clock, so the piston is at the top of its
  travel at 12 and at 6. A real range input lies in the dial, unseen, for
  the keyboard, a screen reader and a controller; a mouse or a finger turns the hand.
- At Molecules, a group of 121 molecules (2 fuel, 25 oxygen, 94 nitrogen) in a cube whose edge
  follows the pressure and temperature at that spot (about 24 nm during intake, 12 nm at the spark).
  Every atom is followed through the reaction into 16 carbon dioxide and 18 water molecules; the
  nitrogen is unchanged. Where two molecules meet, each is pushed out of the other, the lighter one farther, so none passes through another. Early in the intake stroke (about 35°), when the dots bring fresh air to the spot, the burned group and the fresh one cross the view together, so the count goes from 128 back to 121 and the view never empties.

Where the picture simplifies, which the page also says:

- Dots stand for gas. They are far fewer and far larger than molecules, and colored (air blue,
  fuel green, burned gas orange, cooled burned gas tan), though air and gasoline vapor are colorless.
  The dots move as a smooth flow. The gas in a real cylinder is turbulent, and the air comes in as a
  tumbling jet; pressure waves in the pipes are not modeled either. Where a dot passes behind a
  valve's taper it is hidden by the valve.
  Between the Flame and Molecules stops the dots are drawn at six smaller sizes in turn, each a tenth of the last, so that
  something is in view at every zoom; past them, the space between molecules is drawn dark. These dots are scattered
  at random (each cell of a lattice holds none to three, one on average), wander on the molecules' clock while the
  page plays, and are squeezed together with the gas: their spacing goes with the cube root of its density, so a
  view holds about seven times as many at the spark as during intake, as it holds molecules.
- Burned gas is drawn glowing orange. A real gasoline flame gives off only faint light, at short
  visible wavelengths, which we see as blue.
- Iso-octane stands for the hundreds of hydrocarbons in gasoline. The burn is drawn as one step; the
  real one goes through many short-lived fragments. About 1 molecule in 100 of real burned gas is
  carbon monoxide or nitric oxide, and air is about 1% argon; none of these are drawn.
- At Molecules the burn of the group is stretched over 4° of crank so that it can be followed, and the
  molecules' own motion is slowed far more than the engine's.
- The injector is drawn 12 mm to one side of the middle of the cylinder so that the cut shows it.
  The engine is drawn set lengthwise with its belt end toward the driver; in a car that end faces the
  front, or the side when the engine is set crosswise, as in most cars. Burned gas left from the last
  cycle is drawn tan, mixed through the charge; at Molecules it is not drawn. Real molecules fly straight between collisions; here each drifts about
  one place so that it stays in view. Atoms are drawn a little smaller than their real size so that
  each molecule's shape can be seen. The group of molecules is repeated side by side, each copy
  turned a different way, to fill the view.
- The valves are 32 mm (intake) and 28 mm (exhaust) across and the spark plug's gap is 0.9 mm, as
  in a real engine of this size. The fuel spray is one narrow cone of dots; a real injector makes
  several, of droplets far smaller than a dot.
- The engine stands on two mounts, rubber blocks on the rails of the engine bay. The third, on the gearbox, is not drawn.
  The car's body is a shell 3 cm thick, several times thicker than a real one, round an empty cabin.
- Not drawn: oil, coolant, the throttle, the flywheel, the gearbox, the exhaust system, the alternator and its belt.
  Knock is left out: it does not happen at this light load.

The picture is drawn by stepping each pixel's ray through distance functions in a fragment shader
(`js/engine/shaders.js`). While something moves it is drawn at a lower resolution, which the page
adjusts to keep the frame rate, and once at full resolution when it comes to rest. With reduced
motion the engine does not start by itself and zooms are immediate. If the graphics context is lost
the page loads itself again at the same zoom and angle.

Code: `model.js` the engine's geometry, timing, pressure and gas; `flow.js` how the gas moves: the path of
each dot; `mol.js` the molecules and where each atom goes; `shaders.js` the car, engine and the flame's glow; `main.js` the camera, cuts, labels, panel and
controls. `css/engine.css` is the stylesheet. `node tests/engine/model.mjs` checks the model without a
browser, and `node tests/engine/flow.mjs` the gas dots' paths; `node tests/engine/solids.mjs` runs the shader's own shapes
and checks that no two parts share space and that every part is held; `node tests/engine/page.mjs` presses every control in a real one and steps both sliders end
to end looking for jumps.

## Jet engine

A page at `jet/`: a turbofan at cruise, from the whole airplane down to one blade of its turbine. The one slider, "Zoom, and
slow down time", does both. The closer the picture, the slower time runs, and the panel says what one second on the
screen is in the engine.

| Stop | One second here is | What you see |
| --- | --- | --- |
| Plane | one second | The airplane at 35,000 feet, with clouds going by at its real speed |
| Engine | 10 milliseconds | The near half of the engine's cover fades away. Air goes in at the fan. Most of it goes around the core and the rest through it |
| Compressor | 1 millisecond | Nine spinning rings and the vanes between them squeeze the air to a narrower and narrower ring |
| Burner | 0.5 milliseconds | Fuel sprays from twenty nozzles and burns. Cooler air comes in through the holes |
| Turbine | 0.1 milliseconds | Hot gas is turned by the vanes and pushes the blades |

- It is one 3D world. Nothing is swapped for another picture. The cover and the casing fade where they are.
- Time waits while the zoom moves. Play and Pause stop everything together. With reduced motion the page starts paused, and a press on a stop goes there at once.
- **Dots** each stand for the same mass of air, so they are close together where the air is dense. The color is the temperature, from blue through white and orange to red in the flame. Closer in, more dots come in, each for less air: 1 g, then 0.045 g, 0.016 g and 0.0075 g. A dot is a mark, not a thing with a size. Fuel is drawn in pink, with more dots than its mass would give.
- **Green** turns with the fan, **violet** turns with the core, **gray** stands still. The colors are the page's. Real blades are bare or coated metal.
- **The chart** is the top half of the engine cut down the middle, with the pressure behind each ring of the core under it. A yellow box marks what the picture shows.

### The model

`js/jet/model.js`. The size, the counts of rings and the speeds are those of a CFM56-7B, the engine of a Boeing 737-800.
The page's engine is not a copy of it: where no published number was found, the page chose one.

- **The cycle** gives the pressure and the temperature after each part, from the pressure ratios, the losses in each part and the heat that air takes up at each temperature. The fuel is set by the push: 19.3 kN (4,340 lb) from each engine, which is what a 65-tonne airplane needs. The two turbines give the power that the fan and the compressors take. This gives 1,760 °F at the turbine, 780 °F after the compressor and 27 times the pressure at the front.
- **The speed of the air** at each point comes from the mass that must pass there and the room there is.
- **The blades** are worked out from the air. The work of a ring is its speed times the change it makes in the air's sideways speed (Euler). At every radius a blade follows the air as the blade sees it.
- **The dots** follow 52 paths through all of this. They are never inside a blade, a vane, a stem or a wall. Tests check that in small steps of time.
- **The burner**: a third of the core's air goes in round the nozzles and burns all of the fuel. The rest goes along the outside and the inside of the liner and in through its holes.

Published numbers: 1 fan, 3 + 9 rings of compressor blades, 1 + 4 rings of turbine blades, the length and the shafts' speeds
([EASA type certificate E.004](https://www.easa.europa.eu/en/downloads/7795/en)); the counts of blades and vanes at the
front of the compressor, their heights and the pressure ratios ([arXiv 2609.05029](https://arxiv.org/abs/2609.05029)); 24
fan blades and the blades in the nine rings (a bearing maker's guide to the engine); 80 turbine blades
([Aircraft Commerce 120](https://www.aircraft-commerce.com/sample_article_folder/120_MTCE_B.pdf)).

The page's choices: the small compressor behind the fan, the vanes of the later compressor rings, 42 vanes before the first
turbine, the blade counts of the fan's turbine, 20 fuel nozzles, how the air divides in the burner, the holes in the liner,
and shaft speeds of 90% and 94% at cruise.

### What is simplified

- Each layer of air keeps its place between the hub and the casing. There is no layer of slow air at the walls, no leak past the blades' tips and no shock wave.
- A real turbine's vanes and blades are hollow and cooled by air from the compressor. That air is left out, and the page says so.
- The flame is a soft glow behind each nozzle. A real one flickers, and its gas swirls in far finer eddies.
- The fuel pump, the gearbox, the bearings, the pipes round the core and the ice protection are not drawn.
- The airplane is a plain one of a 737-800's size, 39.5 m long and 35.8 m across, without its doors, engines' strakes or control surfaces. The clouds are made up.

### Files and tests

- `model.js` the air, the blades and the paths; `shape.js` the solids; `look.js` and `sea.js` the shaders; `scene.js` draws; `words.js` every sentence and number; `main.js` the camera, the clock, the labels and the panel.
- `node tests/jet/model.mjs` (no browser, a few seconds) checks the engine's sizes, that mass and energy are kept, that no two blades touch, that no dot enters metal, jumps or goes into the burner away from a hole, and every number in the words.
- `node tests/jet/page.mjs` presses every control at a desktop and a phone size, checks the labels, and compares each picture with the one before through the whole zoom and through half a second at seven zooms. It takes sizes and parts (`desktop sweep`), so that several can run side by side.
- After changing any file under `js/jet/` or `css/jet.css`, run `node tests/stamp.mjs jet`.
- `?res=0.3` draws a coarser picture, for tests on a computer without a graphics card.

## Plasma globe

A page at `plasma/`: a museum's plasma globe, from a finger on the glass down to one electron hitting one atom. The one
slider, "Zoom, and slow down time", does both. The closer the picture, the slower time runs, and the panel says what one
second on the screen is in the globe.

| Stop | One second here is | What you see |
| --- | --- | --- |
| Globe | one second | Streamers drift up through the gas. Press on the glass and one goes to your finger |
| One flash | 5 microseconds | A bright tip runs along every streamer, from the ball to the glass, 26,000 times a second |
| Tip | 40 nanoseconds | The tip passes. Electrons come off atoms just ahead of it and drift the other way |
| Atom | 3 femtoseconds | One electron hits a xenon atom. Pick its energy: it bounces off, lights the atom or knocks an electron off |

- It is one 3D world. The view goes into one streamer, and nothing is swapped for another picture.
- Time waits while the zoom moves. Where there is a long wait, the page runs through it quickly and the panel says "Skipping ahead to".
- **The finger** touches where the visitor presses, and lifts when the visitor lets go. On a touch screen it is the visitor's own, so none is drawn. With a mouse a finger is drawn there. With the keyboard on the globe, the arrow keys put the drawn finger there and move it. So does a controller's right stick.
- **The light** is averaged over many flashes, as an eye does it, until fewer than 3 flashes a second would show on the screen. So nothing flickers.
- **Yellow dots** with a minus sign are free electrons. **Red dots** with a plus sign are atoms that lost one. **Small gray dots** are whole atoms. A dot is a mark, not a thing with a size, and each stands for a great many.
- **The chart** is one cycle: the voltage on the ball, and the light under it. At the last stop it is the energy that it takes to light up an atom of each gas, or to pull an electron off.

### The model

`js/plasma/model.js` and `js/plasma/streamers.js`. The numbers are those of a tabletop globe that was measured at the Princeton
Plasma Physics Laboratory: neon with some xenon at 740 Torr, 5,000 V, 26,000 cycles a second, 1 mA through a streamer that is
touched, and 6 cm from the ball to the glass.

- **The voltage** is read off the report's printed trace. The tip sets out 2 µs after the voltage starts to jump. It crosses the gap at 13 km/s on average and slows on the way, as the report's light sensors show.
- **The light** at each place is brightest as the tip passes and then dies away in about 2.3 µs.
- **The streamers** are chains of 26 points. The warm gas carries them up at about 1 cm/s, which is what was measured. They leave the ball at a right angle, pull themselves straighter, keep apart and fork now and then. A streamer goes out when it reaches the top or gets too long. So does one that a finger has drawn out too far, and a new one then takes the short way.
- **The number of free electrons** comes from the current, the speed at which electrons drift and the streamer's width. It gives one atom in 24 million. While the current runs, the electrons drift away from the atoms that lost them, so a streamer has about 10 electrons for each 14 such atoms.
- **The colors** come from the wavelengths and strengths of xenon's and neon's lines, through the eye's response. A screen cannot show a pure line, so the nearest color that it can show is drawn.
- **The atom's energies** are measured levels. Xenon takes in 11.1 eV and gives off light at 473 nm, and it loses an electron at 12.1 eV.

### How it is drawn

The usual way to draw a plasma globe in a browser is to step along each line of sight and add up noise. That costs the most
where the picture is empty, and the streamers wobble with the noise and not with the gas. Two papers point to something
better: work out where the discharge runs first and draw its glow afterward
([Kim and Lin, lightning](https://gamma.cs.unc.edu/LIGHTNING/)), and treat the glow as light given off along a path
([Sivaram and others 2025](https://doi.org/10.1145/3721238.3730674)).

- A streamer is a chain of straight pieces. Each piece is a row of round glows, and the light that a line of sight gathers from it has an exact formula. So nothing is stepped through, joins do not show, and a streamer looks right from every side at every zoom.
- The same formula puts the streamers in the mirror of the ball and in the far side of the glass.
- Light is added up in half floats with four samples a pixel, the brightest parts spill a little as they do in a camera, and one curve fits the result to the screen.
- The glass sends back light by its angle, on both sides of the wall. Near the edge, where a line of sight never leaves the wall, it is bent round as glass bends it.
- Places are worked out from the camera, so that the same world holds from 20 cm down to a nanometer.

### What is simplified

- How the gas swirls is made up, and so is where each streamer starts.
- The share of xenon, the field in a streamer (so the electrons' drift), the gas's temperature and how many electrons are left over for the next flash were not measured. The page picks usual values.
- The dots move at the electrons' average drift. A real electron also flies about at random, much faster, and is turned by every hit.
- At the Atom stop the electron meets two atoms within 5 nm. A real one usually passes hundreds of atoms between hits. The atom's cloud is drawn as a ball or a shell, with the size that its energy gives.
- Light from the glass wall itself, the electrodes' slow wear, and the hand beyond the finger are left out. The room is made up.

### Files and tests

- `model.js` the numbers, the voltage, the tip, the light and the levels; `streamers.js` where the streamers run; `close.js` the dots beside the tip and the atom scale; `shape.js` the solids; `look.js` the shaders; `scene.js` draws; `chart.js` the chart; `words.js` every sentence and number; `main.js` the camera, the clock, the finger and the panel.
- `node tests/plasma/model.mjs` (no browser, a few seconds) checks the numbers against the report, that no streamer goes through a solid or has a kink, and that a finger gets a streamer. It also checks that no electron is made or lost, that energy is kept at the atom, and every number in the words.
- `node tests/plasma/page.mjs` presses every control at a desktop and a phone size, puts a finger on the glass, checks the glow's formula on the graphics card against a plain sum, and compares each picture with the one before through the whole zoom and through half a second at seven zooms. It takes sizes and parts (`desktop sweep`), so that several can run side by side.
- After changing any file under `js/plasma/` or `css/plasma.css`, run `node tests/stamp.mjs plasma`.
- `?res=0.3` draws a coarser picture, for tests on a computer without a graphics card.

### Sources

- [Campanell, Laird, Provost, Vasquez and Zweben 2010, Measurements of the Motion of Plasma Filaments in a Plasma Ball, PPPL-4485](https://doi.org/10.2172/973080): the globe, the voltage, the tip's speed, the light, the drift, forks and touch.
- [Burin and others 2015, Physics of Plasmas 22, 053509](https://doi.org/10.1063/1.4919939): the tip is faster than the electrons' drift.
- [Boyle and others 2014, electron transport in neon](https://researchonline.jcu.edu.au/34578/): the drift speed.
- [NIST Handbook of Basic Atomic Spectroscopic Data](https://www.nist.gov/pml/handbook-basic-atomic-spectroscopic-data) and [Saloman 2004, xenon](https://www.nist.gov/document/jpcrd661pdf): the lines and levels.
- [Wyman, Sloan and Shirley 2013](https://jcgt.org/published/0002/02/01/): the eye's response as formulas.

## Floating balls

A page at `balls/`: a museum exhibit in which beach balls float on the air from an upright tube, from the exhibit down to
the molecules that hit the ball. The one slider, "Zoom, and slow down time", does both. The panel says what one second on
the screen is at the exhibit.

| Stop | One second here is | What you see |
| --- | --- | --- |
| Exhibit | one second | Two balls float one above the other. Drag one aside and it goes back. Try one, two or three |
| Air | 30 milliseconds | The stream goes round the balls and draws in the room's air. Pull a ball to one side and the stream bends round it |
| Skin | 1 millisecond | The 5 mm under the ball, where the air slows down, turns aside and presses |
| Molecules | 15 picoseconds | The last 10 nm under the skin, with every molecule there is |

- It is one 3D world. The view goes to the lowest point of the lower ball, and nothing is swapped for another picture.
- Time waits while the zoom moves.
- **A ball** can be dragged with a finger, a mouse, the arrow keys or a controller's right stick. The hand is slowed like everything else, so a ball follows it slowly at the Air stop.
- **A dot's color** is the pressure at its place: orange is higher than the room's, blue is lower, white is the same.
- **Air from the tube** sets the speed, from 22 to 54 mph.

### Why the balls float

- A jet slows as it rises, so it pushes less higher up. Each ball sits where the push equals its weight.
- The push up is high pressure under the ball, where the air is stopped. It is not low pressure in the fast air at the tube. That air is at the room's pressure when it comes out, and above it when a ball is close. "Fast air has low pressure" compares places along one stream, and not a stream with the still room beside it.
- Two balls share the stream. The pressure is high between them too. That lifts the upper one, and presses the lower one down closer to the tube.
- The way back to the middle comes from the stream following the ball's curve. A ball that is off to one side turns the air to that side, and the air pushes the ball the other way. Seen as pressure: where the stream bends round the ball its pressure is below the room's, and the room's air presses on the far side as hard as ever.
- The pressure that is needed is small: 11 pascals, of the room's 101,325. That is one more hit from below for every 9,271 from above, taken over the whole ball. At the lowest point, where the pressure is highest, it is about one in 400.

### The model

`js/balls/model.js`. A ball is 20 cm across and weighs 35 g. The tube is 3-inch pipe, 7.8 cm inside.

- **The jet** widens as measured jets do ([Hussein, Capp and George 1994](https://doi.org/10.1017/S002211209400323X)), and its momentum stays the same as it rises. Each ball takes a share. The stream goes on with what is left, turned away from the ball's push.
- **How large that share is**, and how stiffly a ball is held to the middle, are fitted to measurements of a single ball in a jet (Davoust and Jacquin).
- **Close to the tube, far off the middle and for two balls** nobody has measured. Those terms are fitted to a flow simulation made for this page (`tests/balls/les.c`) and to a film of the exhibit. The two disagree on one thing. When there are two balls in the simulation and one is a little off the middle, hardly anything brings it back. In the film both come back. The page follows the film.
- **The sway** comes from random shoves that stand for the eddies. The lower ball sways about 3 times a second and the upper about 1.6 times, against 3.4 and 1.5 in the film.
- **The paths of the dots** (`air.js`) come from the same simulation. It was run with a ball in 27 places, and marked bits of air were followed from the tube round the ball. What the ball does to them is kept in a small table (`around.js`, 16 KB): how far it moves the air, how much later the air comes, and its pressure. The page looks up the table for where the ball is now. A formula on top of it lets no air through a ball.
- **The simulation** solves the flow of air on a grid of cubes, 4 to 6 mm wide, and adds the friction of eddies that are smaller than a cube (a lattice Boltzmann large-eddy simulation). A cube is thicker than the layer of air that is slowed by the ball's skin, so that layer is not worked out but put in. It is a guide, not a measurement.
- **Behind a ball in the middle** the page does not follow the simulation. There the simulation lifts the ball about twice as hard as was measured, and it spreads the air so widely that a second ball could not float above, as one does in the film. So the page lets the air follow the skin to 44° past the ball's side, which fits the measured lift, and then close in over about one more radius of the ball.
- **The room's air** (`room.js`) is one body with the stream. The page works out one flow for the slice through the middle, each time a ball or the slider moves. In the stream it is the stream's own speed. It falls off across the slowed air at the rim. Farther out the room's air comes in to replace what the stream drags along, 0.32 of the tube's flow for each tube's width of height ([Ricou and Spalding 1961](https://doi.org/10.1017/S0022112061000834)), round the balls and along the table. That is 0.2 to 0.8 mph. The dots are carried along by this flow, step by step. Its speeds are compared with the simulation's at 514 places (`tests/balls/room.json`). On average they differ by 5% of the speed at the tube, and by 1% in the calm air beside the stream.
- **The eddies** are small at the tube and grow as they rise. They come in rings at first, and throw the air at the rim farther than the air in the middle.
- **The air under the ball** (`gas.js`) is the known flow of a stream that meets a surface, with friction ([Homann 1936](https://doi.org/10.1002/zamm.19360160304)).
- **Molecules** fly straight and bounce off each other as hard balls 0.37 nm across. At the last stop every one is there and every hit is worked out. Farther out a few are picked out of many, and their hits come at the same rate.

### What is simplified

- The room's air is drawn only in a slice 3 cm thick, through the middle. More of it would hide the balls. Dots of it come and go where the air crosses the faces of the slice.
- A streak is longer for faster air, but not in proportion. The room's air is about 100 times slower than the stream, so its streaks would be dots. They are drawn longer to show which way it goes. Its motion is not sped up.
- The dots' paths are the average flow with eddies added. A real jet is more ragged, and its eddies change when they pass a ball.
- The slider for the air changes the whole stream at once. A real blower takes a moment, and its air takes time to rise.
- The table is made from one ball. When the stream meets a second one, the page uses it again, for the weaker stream that is left.
- The dots go where the average air goes. The air in the quiet place above a ball is drawn slow. In the simulation it turns over there.
- How much the tube's air turns about its axis is set so that the balls turn as fast as in the film.
- The hands that bring a ball, or take one away, are not drawn.
- The ball's push has no memory: it follows from where the ball is now. A soft ball's own wobble is left out.
- Molecules do not turn, and all kinds are the same size when they hit. The atoms of the ball's skin are in random places and stand still.
- The exhibit's size is read off a film, and the ball's weight is that of a common beach ball. The exhibit has a brightly lit, dotted backdrop. The page draws a plain wall there.

### Files and tests

- `model.js` the jet, the balls and what they run into; `air.js` the paths of the tube's air; `room.js` the room's air; `around.js` the table of what a ball does to them; `gas.js` the molecules; `dots.js` which dots to draw; `look.js` the shaders; `scene.js` draws; `words.js` every sentence and number; `main.js` the camera, the clock, the hand and the panel.
- `node tests/balls/model.mjs` (no browser, a few seconds) checks that the air and the balls trade momentum evenly, that balls come back and sway as in the film, that two stay up and three do not, that no dot enters a ball or jumps, that the air is where the simulation has it in eight poses (`tests/balls/flow.json`), that the room's air has the simulation's speed and leaves no place empty, that it touches a ball that is pulled aside, how the molecules spread and hit, and every number in the words.
- `node tests/balls/page.mjs` presses every control at a desktop and a phone size, drags a ball by mouse, finger and keyboard, and compares each picture with the one before through the whole zoom and through half a second at several zooms. It takes sizes and parts (`desktop sweep`), so that several can run side by side.
- After changing any file under `js/balls/` or `css/balls.css`, run `node tests/stamp.mjs balls`.
- `?res=0.3` draws a coarser picture, for tests on a computer without a graphics card.

### Sources

- Davoust and Jacquin 2009, "The suspension of a sphere in a turbulent jet", Sixth International Symposium on Turbulence and Shear Flow Phenomena (TSFP-6): the push on one ball at each height, and how it is held to the middle.
- Hussein, Capp and George 1994, Journal of Fluid Mechanics 258, 31: how a jet widens and slows.
- Homann 1936, Zeitschrift für Angewandte Mathematik und Mechanik 16, 153: flow straight at a surface.
- Feng and Joseph 1996, Journal of Fluid Mechanics 315, 367: how a ball held up by a jet moves.

## Bottle on a plane

A page at `bottle/`: a steel water bottle on an airplane's tray table. It is filled and locked on the ground and opened in the air, or
filled and locked in the air and opened on the ground. The one slider, "Zoom, and slow down time", does both.

| Stop | One second here is | What you see |
| --- | --- | --- |
| Seat | one second | The tray, the window and the spray. The climb and the landing are sped up to a few seconds |
| Bottle | 40 milliseconds | The bottle cut open: the water, the air inside and the air around it |
| Lid | 3 milliseconds | The loop that locks the button, the button's hook, the spring at the hinge and the seal |

- **One button** tells the story: close and lock, take off, unlock, press the button. A tap on the lid does the same.
- **Four choices:** which way the trip goes, the lid, how much water, and whether the bottle stands or lies down when it is opened. That makes 16 cases.
- **The two lids.** "Straw + wide" is laid out like Owala's FreeSip: a straw and a wide opening under one cover. "Straw" has only the straw, and a small valve that lets air in but not out.
- **A dot's color** is the pressure of that air, and so is the tint of the air: orange is the ground's pressure, violet is the cabin's. Each dot stands for the same amount of air, so dense air has more dots.
- The chart shows the pressure in the bottle against time. The dotted line is the pressure outside.

### Why it sprays

- An airplane's cabin is kept at the pressure of a mountain about 6,300 feet high. That is 11.6 psi, against 14.7 psi on the ground.
- Air that is sealed in on the ground keeps its pressure. In the air it pushes on the water with 3 psi more than the cabin does.
- When the lid opens, that air has to get out. If the only way out is a straw whose end is under the water, it pushes the water out first. A half full bottle has more air than a full one, so it sprays more: 3.1 oz against 0.6 oz.
- With a wide opening above the water, the air leaves by itself in a few thousandths of a second. If the bottle lies down and the water covers the opening, the water goes first.
- **The other way round** the air outside is denser, so it pushes in. It drives the water down the straw, and air bursts out of the straw's end. In a half full bottle that throws the water up inside. In a full one the water swings back up the straw and a little spills. The model gives far less spray on this trip than on the other one, because the air's first push is inward.
- With the wide opening the seal is large. After landing, the air outside holds the cover down with 2.2 pounds, and the spring cannot lift it. It needs a push.

### The lid

The parts and the order they move in follow the patent of the lid ([US 11,136,170 B2](https://patents.google.com/patent/US11136170B2/en)):

1. The carry loop, folded down, covers the button. While it is there the button cannot be pressed.
2. The loop swings up. Pressing the button turns it 4° against its own small spring, and its hook comes off the edge of the cover.
3. A wound spring at the hinge throws the cover open. In a film of a real one this takes 35 to 45 milliseconds. The cover then bounces off the raised loop and settles after about 130 milliseconds.

The outside is 10.68 inches tall and 3.12 inches wide, as [the maker gives it](https://owalalife.com/products/freesip). The page is not made by or for Owala.

### The model

`js/bottle/model.js` has the sizes, the air, the lid and the springs. What happens after the button is pressed takes minutes to work out, so it
was worked out beforehand for each of the 16 cases (`tests/bottle/bake.mjs`) and the page plays it back (`bottle/data/`).

- **The cabin's pressure** is the standard atmosphere's at 6,309 feet, the mean measured on 113 airline flights ([Aerospace Medicine and Human Performance 91, 715](https://asma.kglmeridian.com/view/journals/amhp/91/9/article-p715.xml)). The flights ranged from 4,232 to 7,956 feet. The rules allow 8,000 feet at most ([14 CFR 25.841](https://www.ecfr.gov/current/title-14/section-25.841)).
- **The water** (`tests/bottle/flow.mjs`) is a cloud of small particles that carry their motion onto a grid of 4 mm cubes, where the pressure is found that keeps the water's volume (the affine particle-in-cell method). One half of the bottle is worked out and the other half is its mirror image.
- **The air inside** is one body of gas with one pressure. It cools as it spreads and takes heat back from the walls in about a quarter of a second. Through an opening it goes as fast as the pressure drives it, up to 437 mph.
- **The straw's water** is one column that is pushed from both ends. When it has all gone down, air blows into a bubble at the straw's end. An empty straw that fills passes the outside level by half its depth, as measured by [Lorenceau, Quéré, Ollitrault and Clanet 2002](https://arxiv.org/abs/physics/0106096). `tests/bottle/model.mjs` checks this.
- **The spray** leaves with the speed the model gives it. The page then works out the flight of every drop, with the drag of the air, bounces off the cover and splashes where it lands.
- **The size of a cube matters little.** With 3 mm cubes, 44.9 mL has left the half full bottle after 446 milliseconds, the same as with 4 mm cubes.

### What is simplified

- The spring, the seal's stiffness and the small valve are our own estimates. The spring is set so that the cover opens as fast as in the film.
- Inside sizes are read off the patent's drawings and photos.
- The straw's water moves as one column, also when the bottle lies down. Real water would run out along the lower side of a straw that lies level.
- Drops that fall close in front of the bottle are left out where its near half is cut away.
- The straw's wall takes no room in the water, and the bottle does not stretch or squeeze.
- The air inside moves toward an opening or away from it, without swirls. Its push on the water as wind is left out: at most a few hundred pascals, for a few thousandths of a second.
- The air that blows out from under the cover is drawn as a jet that slows as it spreads. Real cabin air would also turn hazy for a moment as the moist air cools. The page does not draw that.
- Water is tinted blue and air is tinted by its pressure. Real air has no color.
- The near half is cut away. The springs and the near end of the hinge pin are drawn whole.
- No hand is drawn. The button, the loop and the cover move as if one worked them.
- Playback stops after 1.2 seconds (1.8 for the longest spray). Drops that are still in the air stay there.
- The cabin around the tray is made up. It has no passengers.

### Files and tests

- `model.js` sizes, air, lid and springs; `play.js` reads a case and works out the flight of the drops; `parts.js` the solid parts; `look.js` the shaders; `scene.js` draws; `words.js` every sentence and number; `main.js` the camera, the clock, the steps and the panel.
- `node tests/bottle/model.mjs` (no browser, a few seconds; `--table` prints the 16 cases) checks the air, the lid, the solver against the straw experiment, every file in `bottle/data/` and every sentence.
- `node tests/bottle/page.mjs` goes through the story at a desktop and a phone size, opens all 16 bottles, and compares each picture with the one before through the whole zoom and through the opening. It takes sizes and parts (`desktop sweep`), so that several can run side by side.
- `python3 tests/bottle/bake/lid.py check` fails if two parts of the lid share space while they move. `bottle/data/README.md` says how the data was made.
- After changing any file under `js/bottle/`, `css/bottle.css` or `bottle/data/`, run `node tests/stamp.mjs bottle`.
- A link can open at a moment: `#z=1&case=up-straw-half-stand&t=0.12`. `?res=0.3` draws a coarser picture.

### Sources

- Aerospace Medicine and Human Performance 2020, volume 91, page 715: the cabin pressure on 113 flights (above).
- US 11,136,170 B2, "Container lid with button release and lock".
- Lorenceau, Quéré, Ollitrault and Clanet 2002, Physics of Fluids 14, 1985: water that swings in a straw.
- Jiang, Schroeder, Selle, Teran and Stomakhin 2015, ["The affine particle-in-cell method"](https://doi.org/10.1145/2766996).

## Colored shadows

A page at `shadows/`: a person holds up a hand in front of a white wall that three colored lamps light, as in a museum exhibit called
Shadow Play. Each lamp throws its own shadow, and each shadow takes its color from the lamps that still reach it. One slider follows the light, from inside a lamp's chip to the wall.

| Stop | One second here is | What you see |
| --- | --- | --- |
| Chip | 4 femtoseconds | The layers of a lamp's chip, cut through. An electron meets a hole and gives up energy, and a wave of light spreads from there |
| Lamp | 200 picoseconds | The lamp, cut open: light leaves the chip, and the mirror and the glass aim it |
| Room | 4 nanoseconds | The person, the wall and the three lamps. A thin slice of the air shows where each lamp's light goes and what color the mix is there |
| Shadows | 1.2 nanoseconds | The hand, its three shadows on the wall, and the paths of the light past the hand to the chosen place |
| Wall | 15 picoseconds | A few millimeters of the wall. Every photon that lands there is drawn |

- **Move things.** Drag the hand. Press the wall to choose a place: the slice goes through the three lamps and that place. Sliders set each lamp, the distance from the hand to the wall and the distance between the lamps. The eight colored buttons go to a place where that many lamps are blocked.
- **Look inside each lamp.** At the Chip and Lamp stops, three buttons go to the red, the green or the blue lamp.
- It is one 3D world. The camera moves from one stop to the next, and nothing is swapped for another picture. Time slows with the zoom and waits while the zoom moves. With reduced motion it starts paused.

### The model

`js/shadows/model.js`, in meters.

- **The lamps** are three LED reflector lamps, 11 cm across the lens, 2.55 m up and 3 m from the wall. Their colors are those of common LEDs: 630, 525 and 465 nm, and 17, 32 and 23 nm wide at half their height ([Avago data sheet](https://datasheetq.com/pdf-view/HLMP-HB61-AVAGO.pdf)). Each lamp's power is set so that all three together look white when their sliders match.
- **Inside a lamp** there is one chip 1 mm wide, where a mirror of this shape turns its light straight forward. Bumps on the glass then spread it into the beam. The model gives 0.5 to 0.9 ampere through each chip, which such chips carry.
- **The chip's layers** are 0.2 µm on the side of the holes, 0.2 µm where the light is made and 2.6 µm on the other side, as in [US patent 7,589,355](https://patents.google.com/patent/US7589355B2/en), with a mirror behind them and a rough face in front. Light is 2.43 and 2.47 times slower in the gallium nitride of the green and blue chips, about 3.5 times slower in the red chip's [aluminum gallium indium phosphide](https://pubs.rsc.org/en/content/articlehtml/2014/ra/c4ra11390j), and 1.41 times slower in the clear silicone.
- **The wave** (`js/shadows/wave.js`) follows Maxwell's equations on a grid of points 18 nm apart, in the flat plane of the cut. The mirror, the rough face and the silicone bend it and send it back. Each electron's wave is as long as the lamp's band of wavelengths allows: 34, 13 and 14 femtoseconds. The energy of the electron is that of one photon of the lamp's wavelength.
- **The shadows.** For each lamp, the person's shape is drawn onto the wall from up to 64 points of the lens. The share of the points that are blocked is the share of the light that is missing. That is also what makes the edges soft. Light then falls off with distance, slant and the lamp's beam. 2% of each lamp's light reaches every place on the wall after bouncing off the room.
- **The slice** is worked out the same way, in its own plane: how far light gets from each of 16 places across each lens before it meets the person.
- **The photons.** 100 lux at the middle of the wall is 4.7, 3.4 and 2.5 × 10¹⁷ red, green and blue photons a second on each square meter. At the Wall stop as many are drawn. Farther out each streak stands for many photons, and the page says how many. A streak starts at a random place on the chip, goes by way of the mirror or straight to the glass, and on in a straight line. The person or the wall stops it, or sends it off some other way.
- **Color.** The amounts of the three lamps are kept apart until the end. Then the CIE 1931 color matching functions turn them into the screen's red, green and blue. LED light is purer than any color on a screen, so such a color is made paler until the screen can show it, with its hue and brightness kept.
- **The person** is the [MakeHuman](https://static.makehumancommunity.org/) base mesh with an average adult shape (CC0). The clothes and hair are made by the script in `tests/shadows/bake/`. See `shadows/data/README.md`.

### What is simplified

- The lamps' size, shape, spacing, height and brightness are the page's choice. The exhibit's were not measured. The layers of a real chip vary, and so does the share of the light that gets out of the lamp. The page counts 60%.
- The slice and the lines show where light goes. Clean air would not show them. The light near a lamp is much stronger than the slice shows it.
- The wave is worked out in a flat plane. In a real chip it spreads in every direction. One electron at a time falls here. In a real chip thousands do in the time that one wave takes to leave.
- An electron and a hole are not dots and rings. The marks show where they are.
- A photon is drawn as a short streak in the color that its wavelength has. A real one cannot be seen on its way. The speck of paint that it lights is drawn larger than it is, and stays lit for a moment.
- Light that has bounced is the same everywhere on the wall. In a real room it varies a little, and a hand near the wall reflects some light onto it.
- The wall has a fine paint texture. It is made up.

### Files and tests

- `colordata.js` the measured color table; `model.js` the lamps, the light and the clock; `wave.js` the light inside a chip; `flight.js` which photons are drawn; `lamp.js` the lamp's shape; `body.js` the person and the arm; `figure.js` what each lamp's light runs into; `look.js` the shaders; `scene.js` draws; `chart.js` the chart in the panel; `words.js` every sentence and number; `main.js` the camera and the controls.
- `node tests/shadows/model.mjs` (no browser, about half a minute) checks the light, the shadows, the colors' names, the person, the lamp's mirror, the wave in each chip, the number of photons and every sentence.
- `node tests/shadows/page.mjs` presses every control at a desktop and a phone size, compares the light drawn on the wall, in the air and in the chip with a second count, and compares each picture with the one before through every slider. It takes sizes and parts (`desktop zoom`), so that several can run side by side.
- After changing any file under `js/shadows/`, `css/shadows.css` or `shadows/data/`, run `node tests/stamp.mjs shadows`.
- `?res=0.3` draws a coarser picture, for tests on a computer without a graphics card.

## Holotheater

A page at `holo/`: how patent application [US 2026/0059078 A1](https://patents.google.com/patent/US20260059078A1/en) (Base
Xperiential LLC, published February 26, 2026) puts a dinosaur on a stage with ordinary projectors and no glasses. The dinosaur
is a flat picture on see-through cloth, 15 feet in front of a screen that shows a jungle. A second scene shows a humpback whale in
front of the open ocean. Rain and leaves fall on the dinosaur's cloth, and plankton and torn seaweed drift past on the whale's.

| Stop | What you see |
| --- | --- |
| Theater | The room from the side, with its near wall left out: where each beam goes after the cloth. The side slider turns the view |
| Your seat | The show from the eighth row. Move left and right, and the dinosaur shifts against the trees |
| The join | The line where the two halves of the dinosaur meet |
| The gauze | The cloth's threads, 10 to the centimeter, and light slowed about 70 billion times |

- **Why two projectors.** Gauze lets most of the light through. One projector on the floor draws the top half and one near the ceiling draws the bottom half, so both beams are steep. In the 15 feet behind the cloth, the light that got through climbs to the ceiling or drops to the stage floor. None of it lands on the jungle screen. With the whole cloth lit, 78% would land on the ceiling and the stage floor, 15% on the walls and 7% on the side screens. The application asks for the 15 feet and the two projectors. That the light then misses the screen is what the page's model finds: the smallest gap that does it is 13.5 feet.
- **What you can change.** Light the animal from the floor alone, from the ceiling alone or from the back of the room, or bring the cloth closer to the screen, and a second animal shows up on the screen behind. From the floor alone it is the bottom half that lands there, and from the ceiling alone the top half. That is why each projector draws only the other half. Each half, the background, the side screens and the small things in the air or the water can be turned off.
- It is one 3D world. Nothing is swapped for another picture. The near wall fades where it is. Time waits while the zoom moves. With reduced motion the film starts paused.

### The model

`js/holo/model.js`. Lengths are in feet, as in the application.

- **From its words and its marked sizes**: 15 feet from cloth to screen; cloth 62 feet wide, 37 feet of gauze over 10 feet of black cloth; which half each projector draws; three projectors on the stage for the jungle and two in the booth for the side screens; lenses with a throw ratio under 0.45. The page's projectors need 0.39 and 0.34.
- **Measured off its scale drawings** (Figs. 2A, 2B, 2C and 9): the room, the screens, the rows of seats, and where each lens is.
- **The gauze.** The maker of HOLOGAUZE gives a front gain of 0.15 ([Gerriets](https://www.gerriets.us/us/produtos/projection-screens/projection-fabrics/special-3d-projection-gauze-holo-gauzec-28500)). Shops that sell gauze like it give 78% of the light let through and about 10 holes to the centimeter. The threads are as thick as that takes.
- **The leftover light** is worked out for every point of every surface: a line is drawn back from there through the cloth to the lens. What went through the cloth is dimmed by the slant of the holes, by distance and by the slant of the surface.
- **The depth you can see.** Two eyes 63 mm apart, in the eighth row, get two views in which cloth and screen are shifted by 6.4 minutes of arc. Half of people aged 11 to 49 can still tell 20 seconds of arc ([Frisby test](https://pmc.ncbi.nlm.nih.gov/articles/PMC3861460/)), which is 19 times less. At this distance the page's flat screen cannot show that to your eyes, so the page gives the number.

### The two films

- **The whale** (`whale.js`) is 45 feet long, with flippers and tail each about a third of that, as humpbacks have ([overview](https://en.wikipedia.org/wiki/Humpback_whale)). She swims at 2 meters a second, the speed measured for whales like her when they are not feeding ([Gough and others 2019](https://cob.silverchair.com/jeb/article/222/20/jeb204172/224449/Scaling-of-swimming-performance-in-baleen-whales)). Her tail swings through a fifth of her length. The 4.5 seconds a beat are chosen so that swing, beat and speed fit together as in other swimmers (Strouhal number 0.3).
- **The water** is very clear ocean. Each meter takes 35% (red), 7.5% (green) and 5.5% (blue) as an exponential rate, close to the clear ocean types of [Jerlov](https://pubmed.ncbi.nlm.nih.gov/26192839). Her back is about 30 feet down. The film's camera swims beside her, so the plankton goes past at her speed. It parts around her as water must, with none made or lost.
- **She swims a slow curve** toward the seats and away again, 14 feet from end to end. The way she points at each moment is worked out from how fast she comes nearer.
- **The dinosaur** (`dino.js`) reaches her neck out over the seats once in 36 seconds and looks at them with one eye and then the other. Her head comes to about 25 feet from the eighth row. The feet follow what is known of sauropods like her: front feet like posts with one claw, back feet with three.
- **Rain** (`bits.js`) is heavy rain, 20 mm an hour. The number of drops of each size follows Marshall and Palmer (1948), and how fast each falls follows Atlas and Ulbrich (1977). Only drops of 4 mm and more are drawn, about 5,000 at a time.
- **Leaves** are from ginkgos and tree ferns. Ginkgos are known from about 170 million years ago ([a Jurassic ginkgo](https://en.wikipedia.org/wiki/Ginkgo_yimaensis)), before this dinosaur lived.
- **Close to the lens.** Some leaves, and a patch of thicker plankton and seaweed, pass 3 to 18 feet from the lens. The lens is sharp from 26 feet on, so these are large and soft.
- Both films have 24 pictures a second and a shutter that is open half of the time, so fast things are drawn out into short lines.
- The application says nothing about rain or drifting bits. Shows in such theaters use them. Here they are on the cloth, so they shift against the background just as the animal does.

### What is simplified

- The whale's markings are made up, and her film is graded: its colors keep a little more red than a camera there would record. The second whale is the same model.
- Real water holds many more small bits than are drawn, and real heavy rain many more small drops. Seaweed pieces are 3 to 20 inches long. The patch of thicker plankton near the lens is the page's choice.
- The jungle on the back screen is a still picture, so no rain is drawn there. Drops that land on the dinosaur's legs are not worked out.
- How the dinosaur moves and what she looks at are made up. How far such a neck could bend is still argued about.
- The dinosaur is a Giraffatitan, 39 feet tall and 73 feet long, made for this page. The application's own drawing shows a meat-eater. The colors, the skin's folds and scales, the jungle and the people are made up.
- The net is drawn square and even, with round threads. Real gauze is knitted. Light is not spread by the holes, and it bounces off a thread any way the thread faces.
- The hazy air that shows the beams is the page's. It is drawn near the Theater stop only.
- Gold dots are the projectors' light and green dots are the jungle's. The colors are only the page's, and so is how many there are.
- The application's gauze is sewn from two pieces, with a seam. The seam is not drawn.
- Light that has bounced twice is left out, apart from a little even light.
- With the cloth closer to the screen, its two projectors move with it, as if the whole rig were moved.
- It is an application. As of December 2026 it has not been granted.

### Files and tests

- `model.js` the room, the light paths and the net; `dino.js` how the dinosaur stands and moves; `whale.js` how the whale swims and how water goes around her; `bits.js` rain, leaves, plankton and seaweed; `shape.js` the solids; `look.js` and `sea.js` the shaders; `scene.js` draws the films and then the theater that shows it; `words.js` every sentence and number; `main.js` the camera, the clock and the panel. `node tests/holo/bake.mjs` makes the skins, `holo/data/dino.bin` and `holo/data/whale.bin`, from `dino.js` and `whale.js`. The whale's is fetched when she is first chosen.
- `node tests/holo/model.mjs` (no browser, under a second) checks the sizes, where the light lands, the net, that both animals stay on the cloth, how the whale swims and that she goes where she points, that the dinosaur reaches the seats, that no drop, leaf or plankton goes through an animal or appears in view, and every sentence at every setting.
- `node tests/holo/page.mjs` presses every control at a desktop and a phone size and compares each picture with the one before through every slider. It takes sizes and parts (`desktop sweep`), so that several can run side by side.
- After changing any file under `js/holo/`, `css/holo.css` or `holo/data/`, run `node tests/stamp.mjs holo`.
- `?res=0.3` draws a coarser picture, for tests on a computer without a graphics card.

## Shoulder

A page at `shoulder/`: the right shoulder's rotator cuff, in 3D, to learn what the cuff is, what goes
wrong with it, and what the common physical therapy exercises do to it.

- **Bones are scans** (BodyParts3D, CC BY 4.0, credited on the page and in `shoulder/data/README.md`):
  shoulder blade, collarbone, arm bone, forearm, ribs 1 to 7 with their cartilage, breastbone, and the spine
  behind them (T1 to T7 with its disks). **Muscles are built** as stacks
  of slices fitted to the scans of the same body's supraspinatus, infraspinatus, teres minor,
  subscapularis and three parts of the deltoid, so that the page can bend, thicken and tear them.
  `node tests/shoulder/review.mjs` compares every built muscle with its scan, both ways over the whole
  surface, and fails if 5% of either lies more than 3 mm from the other, any point more than 6 mm, or the
  volume is off by more than 10% (all seven pass with 95% within 0.7 mm). The scans themselves overlap
  the bones a good deal; that is left as it is.
- **Zoom** is continuous with three stops: Shoulder (30 cm across, deltoid on), Joint (17 cm, seen from
  behind and above, the deltoid faded away where it is) and Tendon (5 cm, a cut front to back through the
  supraspinatus tendon where it passes under the acromion; the half nearer the eye fades). Each cuff
  muscle has its own color, which is only the picture's; tendon is drawn white.
- **Conditions**: healthy, tendinopathy (the tendon drawn half as thick again near its end), partial tear
  (half the thickness gone from the underside), full tear (a hole through, and the ball up to 3 mm higher, never nearer the acromion than 2 mm),
  bursitis (the bursa 3 mm thick instead of 0.8 mm, drawn thinner where the acromion leaves less room) and impingement (a weak cuff lets the ball ride up 3 mm as the arm lifts to 60°; the tendon is lit in red where the
  acromion presses on it: where the model has to push it out of the bone's way). The sizes are drawn,
  not measured, and the page says so under each. The tendon is laid over the bones whole and the tear is then taken
  out of it, so a tear stays open at every lift. The cut at Tendon runs along the torn part and turns with it.
- **Lift the arm** (0 to 150°, in the plane of the shoulder blade) and **Turn the arm** (60° in or out).
  The shoulder blade turns up by a third of the lift (Inman's 2 to 1 rhythm) and tips back 21° over the whole
  lift. The collarbone carries it: it swings back 16°, rises 7° and rolls back 31°. Those are averages measured with
  pins in living shoulders (Ludewig 2009; the measured rise is 6°, and 7° keeps this body's collarbone off its second
  rib), spread evenly over the lift. The blade also turns a little about the vertical
  where that is needed to keep it off the ribs (worked out ahead, `shoulder/data/pose.json`). In this
  scan the acromion sits low, so the ball slides down in its socket just enough to keep 2 mm between the bones and 0.8 mm over the supraspinatus tendon's end with a healthy bursa on it (up to about 7 mm); real shoulders slide less, and the page says so.
- **Exercises**: five from the AAOS conditioning program (pendulum, sleeper stretch, turning out and in with
  a band, and turning out with the arm up), and nine more from a physical therapy program (windshield wiper,
  the PNF D2 diagonal lift, bent-over raise, arm back with a band, high row, arms out on a ball, foam roll
  for the upper back, plank and side plank). Each moving one plays once round, with Play and a slider; the
  three held poses have neither. The muscles of this model that each one works are lit: for the AAOS ones
  those the program lists, for the rest those a source says make one of its movements. Where the main
  muscles are not in the model (the trunk in a plank, the latissimus dorsi in pulling the arm back), the
  page says so. The poses are in `js/shoulder/exercises.js`. The body is not drawn leaning or lying down:
  the arm is posed as it is relative to the body, and the page says so.
- **Each muscle** (in the panel) gives each muscle's length against its length at rest, from the model.
  The numbers under the picture (the narrowest gap between arm bone and acromion, and the ball's slide)
  are from the model too. Every sentence on the page has a source, listed under it (`js/shoulder/facts.js`).
- A tap on a muscle in that list makes it **pull alone**. The arm turns a degree at a time, the way that shortens
  that muscle fastest in the model (`model.contract`), up to 40°. It goes no further than 150° up, 60° in and
  90° out, and the elbow stays out of the body; at a limit the arm goes on along the limit. The arm's weight
  and the other muscles are left out, and the shoulder blade still turns with the lift. The view goes round to
  the front for the subscapularis and the front of the deltoid, which cannot be seen from behind, and the part of
  the deltoid that pulls stays in the picture as far in as the Joint. When the front or the middle of the deltoid
  pulls alone, the ball rides up 3 mm where there is room. Cadaver shoulders lifted by the deltoid alone showed
  the ball moving up (Sharkey and Marder 1995); the size is the page's own, and the page says so. From the arm
  hanging, each pull is what the sources say that muscle does.
- How a muscle bends is a rule, not a simulation. Each muscle's middle line is pulled tight from the place it
  leaves its own bone, over a ball about the joint's middle, to the arm bone. This is the obstacle-set method of
  Garner and Pandy (2000) with one ball. The muscle's slices keep the shape and the offset from that line
  that they have at rest, and the belly takes up the change of length. A slice is then pushed out of any bone
  it was not already in at rest, never to the far side of that bone.
  - The middle line also goes round the shoulder blade and the arm bone, so a belly bends round the root of the blade's
    spine. A bend or a twist too sharp for the muscle's thickness is spread over more slices.
  - The infraspinatus and the teres minor pass under the acromion. Where there is too little room for them, they are pressed
    thinner, and a belly spreads sideways.
  - Where the supraspinatus, the infraspinatus and the teres minor would run into each other, each gives way by half.
  - The three parts of the deltoid are one sheet (`js/shoulder/sheet.js`): a net of fibers from the whole origin to the
    arm bone. At each pose the net is pulled tight, resists bending, and lies on the bones and the cuff under it. The
    three scanned shapes are carried by the net, so they stay edge to edge, and each keeps its volume to within 6%.
    How long each fiber is comes from the net; the lengths and leverage in the panel come from the lines.
  - The supraspinatus slides sideways where the coracoid or the spine of the shoulder blade would be in its way, and the
    infraspinatus where the spine would be.
  - The infraspinatus, the teres minor and the subscapularis wind on to the ball when the arm bone turns about
    its length further than the tendon can follow. The wound part goes round with the bone. Without this, a
    tight line slides sideways off the ball there and the length jumps.
  - The supraspinatus joins the arm bone further along its footprint as the footprint nears the socket, so that
    its line does not pass through the socket with the arm high.
  - A muscle's leverage is how much its line shortens for each degree the arm turns (tendon excursion, An and
    others 1984). `model.contract` and the lengths in the panel use it.
- The leverage is checked against measurements. Axford (2024) pulled each tendon with 20 N in eight cadaver
  shoulders and gave the leverage about all three axes of the joint, for 10° to 60° of lift at the joint.
  `tests/shoulder/axford.mjs` holds those tables, scaled to this ball. Over the measured poses, the axis each
  muscle turns the arm about is 6° to 14° from the measured axis on average. The leverage is 0.98 to 1.10 times
  the measured size for five muscles, 1.24 times for the teres minor and 1.26 times for the back of the deltoid.
  The rule this one replaced (each slice took a share of the arm bone's turn) was 9° to 45° off, and up to 1.5
  times the size. Known differences that remain, against Axford and against Ackland and others (2008), who
  measured lift leverage up to 120° of lift:
  - The supraspinatus lifts the arm out to the side less than measured once the arm is high (2 mm against 10 mm
    at 90°).
  - The infraspinatus's lift leverage in the plane of the shoulder blade rises with the lift; the measured one
    falls.
  - The teres minor pulls a low arm down more than Ackland measured (13 mm against 2 mm at 30° of lifting out
    to the side). It is nearer Axford's figures.
  - The front of the deltoid has 5 to 10 mm less leverage for lifting out to the side than Ackland measured, and
    the middle of the deltoid 10 mm less at 120°.
  - With the arm already lifted, the back of the deltoid, the teres minor and the infraspinatus no longer drop
    it as the old rule did. From 90° in the plane of the shoulder blade, a 40° pull by the infraspinatus ends at
    95° (it was 82°), by the teres minor at 84° (73°), and by the back of the deltoid at 80° (77°).
  - At the far ends of the range (the arm high, behind the body and turned out) the supraspinatus's and the
    infraspinatus's lines pass up to 9 mm inside the shoulder blade, and nothing was measured there.
  The page says that the leverage is close to the measurements and not the same, and names the largest
  differences.
- Labels are DOM elements. Each is shown only where its part is really seen: the page draws a small
  picture of which part is at each pixel and how far away it is, and the label's dot goes to the nearest place its
  part shows.
- The cut at Tendon runs along the tendon and turns with its twist. The forearm fades where it would stand between the
  eye and the shoulder. Choosing a condition goes in to Tendon, because what it changes is hidden under the acromion.

Code: `model.js` the bones, pose, gap and muscles; `sheet.js` the deltoid; `view.js` the WebGL2 drawing (a cut plane with its faces
filled in using the stencil buffer); `facts.js` every statement and its source; `main.js` the camera,
labels, panel and controls; `geom.js` and `solid.js` helpers. WebGL helpers come from the shared `js/gl/gl.js`. `css/shoulder.css` is the stylesheet.
`tests/shoulder/`: `build-data.mjs` and `build-pose.mjs` make the data; `review.mjs` checks the muscles
against the scans; `model.mjs` checks the model at hundreds of random arm positions (bones apart, no new
points inside bone, no folds, which muscles lengthen and shorten as the textbooks say, where each muscle
pulling alone takes the arm, and each muscle's leverage against the measured leverage in `axford.mjs`, with the
joint's angles worked out in `isb.mjs`); `page.mjs`
presses every control and sweeps every slider looking for jumps. After changing any file under
`js/shoulder/`, `css/shoulder.css` or `shoulder/data/`, run `node tests/stamp.mjs shoulder`.

## Overshoot saccades

A page at `saccade/`: two eyes in 3D follow a target on a screen, to show what a clinic note of
"overshoot saccade due to poor pursuits" means. Pursuit is the smooth movement that follows a moving
object. A saccade is a quick jump. An overshoot saccade starts behind a moving target and lands ahead of
it (the definition used in Sanz, Aivar and Tejedor, IOVS 2026). Overshoot can also mean hypermetria:
jumps to a still target that go too far. A tap on the screen makes the target jump, to show that.

Studies have not shown that poor pursuit by itself makes saccades go too far. With saccades sized as measured, once the eyes have learned the swing the model's saccades land on the target or a little short of it, even with poor pursuit. So the
page has two separate settings: healthy or poor pursuit, and accurate or overshoot saccades. Poor pursuit
needs many more saccades, so when saccades go too far, many more land ahead of the target. The page says
this in "What the clinic's note may mean". It opens on poor pursuit with overshoot saccades.

- **One world, three stops**: Screen (the eyes and the screen 60 cm away, with a line of sight from each
  eye), Eyes (seen from in front) and Muscles (both eyes and their muscles from above). The eyes,
  muscles and screen are to scale; muscle widths and thicknesses are the page's estimates. The skull,
  eyelids and fat are left out. Between Screen and Eyes the camera swings around the side and stands
  back, so that both stay in view. Time stands still while the view zooms.
- **The screen** shows a grid (1° and 5°), the target in gold, orange ticks where overshoot saccades landed in the last 2 s, and in light blue a ring wider than the target and a 0.4 s trail where the eyes look, as an eye
  tracker would. A box in the corner shows what the right eye sees, 5° across, with a ring for the central
  2°. The page says that during a saccade the brain turns vision down.
- **Controls**: healthy or poor pursuit, accurate or overshoot saccades, Play, the speed of time (1/100 of
  real speed to real speed), "Stop at the next saccade", the target's top speed (5 to 40°/s), whether the
  target swings by itself, and a tap or drag on the screen in the picture to move the target there.
- **The model** (`js/saccade/model.js`, stepped 1 ms at a time, the same every run):
  - Pursuit: eye speed moves toward gain × target speed, with the gain 0.95 (healthy) or 0.5 (poor, an
    example value) at every speed, and a 100 ms latency. A target that swings regularly is predictable
    (Barnes 2008), so after one full swing the eyes' speed no longer lags the target's (one swing, and no lag at all, are the page's choices). A new speed is learned again.
  - A saccade starts when the eyes, at present speeds, would reach the target in under 40 ms, over
    180 ms, or never (de Brouwer et al. 2002), and not within 0.5° of it (the page's choice). It begins
    125 ms later (200 ms for a still target).
  - Size, as measured by de Brouwer et al. (2002): 0.9 × the position error plus 0.109 s × the retinal
    slip, with slip above 15°/s counting at 0.09 s, both as seen 90 ms before the saccade. For a learned swing the slip is the mean slip from then to the end of the saccade (the page's choice), so a saccade made as the target slows for a turn does not go too far. The
    "overshoot" setting makes each saccade 4/3 of that size. The 4/3 is the page's example, and the page
    says so. The page counts every saccade; studies count only those of 1° or more, and the page says so.
  - Duration 23 ms + 2.7 ms per degree (Collewijn et al. 1988), with a smooth minimum-jerk speed
    profile, so a 10° saccade takes 50 ms and peaks at 375°/s.
  - Each saccade is sorted as catch-up, overshoot, anticipatory or back-up (Sanz et al.), with "on the target" meaning within 6.8% of the saccade's own size from the target's middle. That is how much measured saccades to a still target varied (de Brouwer et al. 2002, Table 1); using it this way is the page's choice. A saccade to a still target is past, short
    or on it.
  - The eyes obey Listing's law and both aim at the same point on the screen. Muscle paths run straight from their origins to the eye and around it (no pulleys; the page says so). Where two muscles cross, one lies on the eye and the other rides over it: the superior rectus over the superior oblique's tendon, the inferior oblique over the inferior rectus. Rectus insertions follow
    Apt and Call (1982). Nerve signals are 100 + 4 × position + 0.95 × speed spikes/s
    (Robinson 1970, monkeys), never below zero. A saccade's burst starts and ends 4.4 ms ahead of the movement (King et al. 1981),
    and the opposing muscle's cell is silent for as long, however small the saccade (Sparks 2002). The cells of the inner and outer
    muscles count sideways, and those of the other four count up, down and twist. Muscles are drawn brighter red with a higher signal, and their outlines do not change with it.
- **Panel**: a trace of how far the eyes are ahead of the target or behind it over the last 2 s (orange dots where overshoot saccades landed; the line is broken at each turn of the target, with a thin line drawn in gold there), where the last saccade landed, the measured gain, how many of the
  last 5 s's saccades overshot, and the last saccade's size, duration and top speed. "Each muscle" lists
  all six with their nerve signals; pointing at one lights it in gold.
- **Tests**: `node tests/saccade/model.mjs` (no browser) checks the main sequence, gains, how often each kind of saccade happens with each setting at every target speed from 5 to 40°/s, that learned pursuit does not lag, that the trace steps only at saccades, that no two muscles share space, the definitions, a jump to a still target, each muscle's pull and length
  change, Listing's law, Hering's law, the nerve burst and pause, and that muscles and nerves are closed solids and the iris stays behind the white of the eye. `node tests/saccade/page.mjs`
  (`--quick` for the desktop only) presses every control at a desktop and a phone size. After changing
  any file under `js/saccade/` or `css/saccade.css`, run `node tests/stamp.mjs saccade`.
  `node tests/saccade/shots.mjs <dir>` writes screenshots for a reviewer.

## Gear fidget

A page at `gears/` that answers one question: can gears cover the faces of a regular octahedron, meshing and
turning together like the brass fidget cube with gears on four of its six faces? Yes. The page shows the cube with
four gears and the octahedron with eight, in 3D, built from the same kinds of parts as the toy. Drag a gear and
the rest turn with it. A Take apart slider spreads the parts out along each gear's axis.

- **The answer** (in this README only; the page shows just the picture and its controls, at Gabe's asking): gears that touch spin opposite ways, so a loop of meshing gears turns only if its
  count is even. Four faces meet at each corner of an octahedron, three at each corner of a cube. So an
  octahedron carries eight gears, and a cube only a ring of four. The page no longer shows the cube with six
  gears (Gabe's choice); `tests/gears/model.mjs` still checks that it jams.
- **The gears** (`js/gears/model.js`): bevel gears with their axes from the solid's center through the middle of
  each face. Neighbors' axes meet at 90° on the cube and 70.53° on the octahedron (180° less the 109.47° angle
  between two faces). Their pitch cones touch along the line through the middle of the shared edge, so each cone's
  half-angle is half that: 45° and 35.26°. All gears are the same size, so all turn at the same speed.
- **The teeth** are cut as bevel-gear machines cut them: the blank is rolled against a flat crown gear with straight
  20° tooth sides, computed when the page loads. Two gears cut by the same crown gear mesh at any angle between
    their axes. Each tooth is thinned by the middle of the range JIS B 1705 (bevel gears, grade 0) gives for its
  module and size: 0.054 mm on the cube and 0.050 mm on the octahedron, so a pair has 0.11 and 0.10 mm of
  backlash. The gear the visitor turns drives. Each driven tooth rests on its driver's flank, and when the turn
  changes way the driven gears stand still until the driver has crossed the backlash. The cube's gears have 14
  teeth and the octahedron's 13. Each gear is turned so that a tooth faces a gap at each of its contacts. Around every corner
  these turns agree for any tooth count; the test tries counts from 9 to 23. With 14 teeth (any count of 2 more
  than a multiple of 4, with the ring set as here) all six gears on a cube would also sit together at rest.
- **The parts** (`parts()` in model.js, drawn by `js/gears/scene.js`), as in the toy: a brass core, and on each face
  a washer, a gear with a ball bearing fitted into it, and a flanged screw through the bearing into the core. The
  teeth's inner ends reach below the gear's flat back, so the core's faces sit lower and the washer is thick; the
  core's edges are cut back. The test checks that the core touches no gear. The toy's own gears are flat; these are
  bevel gears so that they also mesh at 70.5°. The bearings' balls go round at 0.61 of the gear's speed, as balls
    do with the outer ring turning and the inner ring held. Taking the parts apart is a slider the visitor moves; it
  never plays by itself, and the gears cannot be turned while the parts are apart. Each screw turns as it comes
  out, one turn for each 0.3 mm thread pitch, until its thread has left the hole.
- **How it looks** (`js/gears/look.js`, shared with the workshop page): the metal reflects a lit room (pale walls
    with shelves, tube lights overhead, a window), and each part carries the marks of how it is made: fine turning
  grooves round a gear's axis (not on the tooth flanks and gap floors, which the form cutter makes), fly cutter
  arcs on the core. The tube lights cast a soft shadow from a shadow map,
  and gaps that little light reaches are darkened from the depth picture. Downward faces reflect the desk. Each
  reflection is blurred by as much as one pixel sees, so that a small polished cylinder does not break up into
  stripes. The core sits on a small stand (`STAND` in model.js) that touches no gear, on a walnut desk. The stand is
  not part of the toy. Taken apart, the core stays on the stand and the other parts are an exploded view, each on
  its own axis. The view cannot go below the desk. The room, the desk, the stand and the marks are the page's own
  choice, not measured. A browser that cannot draw into a
    floating-point picture gets the plain lighting the page had before; its lights stay in the room as the view
  turns. In the workshop, steel is a satin mid gray,
  black oxide a dark gray and the machines' cast iron lumpy under its paint, as in photos of real shops.
- **Controls**: the shape, Play (off with reduced motion), a Spin slider, Take apart, and a tick box that colors
    the gears by the way they spin, seen from outside (gold and blue). Dragging off the gears, or the arrow keys on the picture, turns
  the view; a double click puts it back. A controller's right stick turns the view, the triggers turn the gears,
  and the bumpers change the shape.
- **Tests**: `node tests/gears/model.mjs` (no browser) checks which sets can turn against an independent search for
  a loop with an odd count, turns every meshing pair through two tooth spacings and fails if a tooth enters
    another, checks that a gear held still lets its neighbor turn by the backlash and no more, that the backlash is
  within JIS B 1705 grade 0, that each driven tooth rests on its driver's flank, that the driven gears wait while a
  driver turned back crosses the backlash, and that a screw turns once for each thread pitch it comes out, and
  checks the core and the gears that do not mesh. It also checks that every part is a closed solid with its faces looking
  out, and that the stand holds the core, clears everything that turns, and keeps every part above the desk.
  `node tests/gears/page.mjs` (`--quick` for the desktop only) presses every control at
    a desktop and a phone size, drags a gear, sweeps Spin and Take apart, and checks that the lit view stays above
  the desk. After changing any file under
  `js/gears/` or `css/gears.css`, run `node tests/stamp.mjs gears`.
- **Making it** (`gears/make.html`, linked from the gears page as "How to make the parts"): for each toy and each
  part, a dimensioned drawing and the part being machined from brass, step by step.
  - Sizes (`js/gears/spec.js`, from `MM` and `blank()` in model.js): the gears are module 1 (cube, 14 teeth, Ø15.42
    over the teeth) and module 0.9 (octahedron, 13 teeth, Ø13.17), so both toys come out about 2 cm across. A 681XZZ (shielded)
    ball bearing (1.5 × 4 × 2 mm, seven 0.6 mm balls, bought) is held in each gear with retaining compound, flush
    with its outer face. A shoulder screw (M1.4 × 0.3) clamps the bearing's inner ring and a spacer (the washer,
    Ø2.2 × Ø1.6) to the core; the inner ring sits on the screw's Ø1.5 shoulder. The cube's core is 9.00 mm across; the octahedron's is 11.00 across faces, with 1.20 mm flats on its
    edges and corner flats 14.00 apart.
  - Drawings (`js/gears/drawing.js`, SVG built from numbers): third-angle views, hatched sections, a gear data
    table and a title block. Pinch, scroll or use + and − to zoom. These are the page's own engineering choices,
    not the real toy's drawings.
  - Machining (`js/gears/plan.js` for the steps, `js/gears/cut.js` to replay them, `js/gears/shop.js` and
    `js/gears/make.js` to draw them): gears are turned in a 3-jaw chuck, finished on an expanding mandrel, then
    their teeth are cut one gap at a time with an involute form cutter, the blank on a dividing head tilted to the
    root angle. The cube's core is milled in a vise; the octahedron's is squared in the vise and four of
    its edges chamfered there; in an indexer a 5C square collet then holds it for four faces, four edges and their
    holes (head at 35.26° for a face, 45° for an edge), and for the other end it is screwed by two finished faces to
    a V block in the same collet. Spacers and screws are turned from rod in
    collets; the screw's thread is cut with a die and its slot with a slitting saw. Times are real machine
    times: each pass is its drawn travel over its feed. The animation plays them faster (the page says the total).
    A real cut takes about 0.05 mm a turn at up to thousands of turns a minute, too fine and too fast to see, so the spindle is drawn with fewer
    turns and a wider bite in each, mostly 0.25 to 2.25 mm (`js/gears/spin.js`; the tool line says so). The metal goes only
    where the drawn edge is, when it is there: a fly cutter's one bit leaves a step that waits for it to come
    round, and on the lathe the old diameter stands until it has turned to the bit. On the mill the table
    carries the work under a still spindle. The mill is drawn with its column, knee and saddle, a head that tilts on
    its ram, or, for the gear cutter, an arm over the arbor with a bracket at the arbor's far end. What stands on the
    table is bolted into its slots. Chips leave the way the edge pushes them, over the top of a lathe's bit or along the path
    of a mill cutter's teeth, and lie where their fall ends (`js/gears/chips.js`). How fast they leave and how widely they
    scatter are the picture's choice. Setting a part up again by hand is not shown. Spindle speeds suit HSS tools in
    free-cutting brass. A form cutter on a tilted head is how a home shop makes a bevel gear; the
    tooth is then an approximation, which is why the drawing says to check the mesh in pairs.
  - Tests: `node tests/gears/make.mjs` (no browser) plays every plan and fails if the finished part differs from
    its drawing (diameters, lengths, faces, holes, every gap, the slot), a tool comes within 0.4 mm of the jaws,
    a speed is out of range, a holder touches under 15 mm² of the part, a pass takes no metal or its time is not its
    travel over its feed, a tap or die is not backed out, or the center drill or gear cutter is off its drawn shape.
    `node tests/gears/contact.mjs` (a few minutes a part) compares pictures one frame apart, as played, and fails if any
    metal went that the drawn edge was not within 0.12 mm of in between.
    `node tests/gears/collide.mjs` (a few minutes a part) plays every step in the 3D
    shop and fails if anything runs into anything: tool, post or tailstock into the chuck, jaws, collet or mandrel;
    a tool's body into the part; a mill cutter into the vise or fixture; anything on the table into the machine's column,
    head or arm. `node tests/gears/makepage.mjs` (`--quick` for the desktop only) checks that no
    text on a drawing overlaps other text or leaves the frame, steps through every machining step, and fails on a
    control that moved, a blank picture, a tool line that names the wrong tool, words from another setup, a spindle
    that turns while paused, or a spindle axis that moves on the mill.

## Sun, Earth and Moon

Two pages at `sky/` that show the same world in two ways. Both have a tile on the landing page.

- **One long zoom** (`sky/`) goes from outside Neptune's path down to a person on a beach. It has six named stops: Sun, Year, Moon, Earth, Coast and Beach.
- **Two beaches** (`sky/beaches.html`) shows two beaches at the same moment. Far out both halves are one picture. As the zoom goes in, each half turns to its own beach.

### What a visitor can do

- **Zoom** is continuous. Time waits while the zoom moves.
- **The strip of time** changes with the zoom: years of eclipses, a year of day length, a month of Moon shapes, a day of tide and daylight. It is dragged under the line that marks now. Play runs time faster far out and slower near an eclipse.
- **Beaches**: Cádiz, Sydney, Eastport (Maine), Galveston, A Coruña and Tahiti. Choosing one flies up until the whole Earth is in view, round it, and down again.
- **Coming up** lists the next eclipses that the beach can see. A press goes to a little before one and plays it.
- **Beach, Sun, Moon** (at the Beach stop) turns the person's view. If the Sun or Moon is down, time goes on until it is up.
- **The round picture** is the Sun or Moon as seen from that beach, magnified.

### The model

- **One rule for light** (`js/sky/shaders.js`): every point is lit by the part of the Sun's disc that it can see past Earth and the Moon. Night, the Moon's shapes and all eclipses come out of that rule.
- **Orbits** (`js/sky/astro.js`, `series.js`): trigonometric series fitted to positions from JPL's DE440, from 2000 to 2050. The Sun is within 1.5 arcseconds and the Moon within 4 arcseconds of a second source over the dates the pages allow. Earth is flattened, wobbles (nutation) and slows (delta T).
- **Tides** (`js/sky/tides.js`): a sum of harmonic constants from the nearest gauge, with the 18.6-year corrections. Eastport, Galveston and Tahiti (Papeete) use NOAA's constants. Cádiz, A Coruña and Sydney use TICON-4.
- **Air** (`js/sky/light.js`, `shaders.js`): single scattering by air, haze and ozone, added up along each line of sight. The camera's exposure follows the light. Nights are drawn brighter than they look.
- **Beaches** (`js/sky/land.js`, `shapes.js`, `landmarks.js`, `sky/data/<place>.bin`): land height from the Copernicus DEM, the line between land and sea from ESA WorldCover, and ground pictures from Sentinel-2. The shape of each beach near the water, its slope and its sand are set by hand from descriptions of the real one.

### What is simplified

- The sand's fine shape, single houses, trees, boats, posts and waves are made up. The landmarks are built from simple shapes at their real places and sizes.
- Rings, paths, shadow cones and the lines to the round picture are drawing aids. Earth's path is gold where the chosen beach has long days and blue where it has short ones.
- The solar corona is one drawn pattern. The real one is different at each eclipse.
- The weather is always clear, and the tide leaves out wind and air pressure.
- Boats and floats rise with the tide and rock a little. The rocking is made up.

### Files and tests

- `js/sky/play.js` is the clock, the zoom, the flights and the drawing loop for both pages. `ui.js` is the controls they share. `main.js` and `beaches.js` are what each has for itself. `render.js` draws, `camera.js` places the camera, `overlay.js` draws the lines, `tape.js` the strip of time, `words.js` the sentences and numbers, and `almanac.js` looks for eclipses in the background.
- `tests/sky/model.mjs` (no browser, a few seconds) checks the orbits against JPL, 135 eclipses against NASA's lists, the tides against NOAA, and every sentence against the model. The saved figures are in `tests/sky/reference.json`.
- `tests/sky/page.mjs` presses every control on both pages, sweeps the zoom and the time in small steps looking for jumps, and checks that no control moves.
- `tests/sky/bake/` holds the scripts that made the land data. They need Python with numpy and Pillow and are not part of the site.

### Sources

- Orbits: [JPL DE440](https://ssd.jpl.nasa.gov/planets/eph_export.html). Eclipse lists used for checking: NASA's Five Millennium Catalogs, by Fred Espenak and Jean Meeus.
- Tides: [NOAA CO-OPS](https://tidesandcurrents.noaa.gov/) and TICON-4 (Hart-Davis and others, CC BY 4.0).
- Land height: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
- Land and sea: © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium (CC BY 4.0).
- Pictures from above: Sentinel-2 cloudless 2016 by EOX IT Services GmbH, contains modified Copernicus Sentinel data 2016 (CC BY 4.0).
- Earth by day and night, and the Moon's color and height: NASA (Blue Marble, Black Marble, LRO).

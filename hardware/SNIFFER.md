# Spoilage sniffer: build guide

A small box in the crisper drawer or fruit bowl that **smells when produce starts going off**, runs your fan to keep air moving, and tells the SpoilSpecter app which items to check.

## Start here: first-timer version (about 45 minutes)
Use `sniffer_simple/sniffer_simple.ino`. It's 30 lines and needs **no breadboard, transistor or soldering**, only plug-in modules and jumper wires.

**You need:** an Arduino Uno + USB cable, an **MQ-135 sensor module**, a **5 V relay module** (1-channel, the blue box with 3 pins on one side and screw terminals on the other), your fan, and 6–8 jumper wires.

**Wire it:**
| From | To |
|---|---|
| Sensor VCC / GND / AO | Arduino 5V / GND / A0 |
| Relay VCC / GND / IN | Arduino 5V / GND / pin 7 |
| Arduino 5V (second wire) | relay **COM** screw terminal |
| Relay **NO** screw terminal | fan **red** wire |
| Fan **black** wire | Arduino GND |

The Arduino has one 5V pin, so use a breadboard rail or a splitter jumper to share it, or power the fan from a USB power bank instead (red → COM side, black → power bank ground).

The relay is just a switch the Arduino can flip. It clicks when the fan turns on, which is handy for checking it works.

**Run it:**
1. Install the Arduino IDE, plug in the board, open `sniffer_simple.ino`, press **Upload**.
2. Open **Tools → Serial Monitor**, set it to 9600. Wait 60 seconds while it warms up. Keep only fresh air near the sensor; it learns "fresh" right after.
3. Bring an overripe banana, or a tissue with a dab of hand sanitizer, close to the sensor. The number climbs, the relay clicks and the fan spins.
4. Too sensitive or not enough? Change the `60` in `threshold = fresh + 60;` and upload again.

**If something's wrong:**
| Problem | Fix |
|---|---|
| Fan is on all the time | Your relay is "active-low": swap `HIGH` and `LOW` in the two `digitalWrite` lines |
| Numbers never change | Check the sensor's AO wire is on A0 (not D0); wait the full 60 s warm-up |
| Arduino resets when fan starts | The fan draws too much: power it from a USB power bank instead of the Arduino's 5V |
| Upload fails | Tools → Board → Arduino Uno, Tools → Port → pick the one that appears when you plug in |

The rest of this guide is the **advanced version** (speed control, auto-calibration, sending data to the app). Only move on to it once the simple one works.

## Why it matters (pitch version)
- Expiry dates in the app are estimates. The sniffer **checks them against reality**: if the crisper smells like ripening fruit two days early, the app moves those items to the top of "Use first".
- Ripening fruit releases ethylene, which makes nearby fruit ripen faster. Moving air helps clear it, and the fan does that only when needed, not all day.
- One sentence for judges: *"The app guesses when food will go off; the sniffer confirms it."*

## Be honest about what it can and can't do
- The MQ-135 sensor detects a **mix of gases** that rotting food gives off (alcohols, ammonia, other volatile compounds). It is **not** an ethylene-specific sensor; those cost $50+.
- It can tell **that** something in the drawer is going off, not **which** item. The app narrows it down using its expiry estimates.
- Cold and humidity change the readings. Calibrate in the place you'll use it and avoid condensation on the board.
- A brand-new MQ sensor drifts for its first 24 hours of use. Run it overnight before the hackathon if you can; the 2-minute warm-up in the code is the minimum.

## Parts (about $15 if you have an Arduino)
| Part | Notes |
|---|---|
| Arduino Uno or Nano | Any 5 V Arduino. ESP32 also works (use a 3.3 V-safe sensor reading) |
| MQ-135 gas sensor **module** (with the little board) | MQ-3 also works and reacts more to alcohol |
| Your 5 V DC fan | Small 40–60 mm PC/5 V fan is ideal |
| NPN transistor (2N2222 / PN2222) **or** logic-level MOSFET (IRLZ44N) | The Arduino pin can't power the fan directly |
| 1 kΩ resistor | Between pin 9 and the transistor |
| 1N4007 diode | Protects the Arduino from the fan's voltage spike |
| Breadboard + jumper wires | |
| A plastic container with holes | The enclosure. Fan on one side, sensor near it |
| USB cable / power bank | USB power is enough for the sensor + a small fan |

If your fan is 12 V, power it from a separate 12 V supply through the transistor and connect that supply's ground to the Arduino ground.

## Wiring
```
            5V ───────────┬─────────────┐
                          │             │
                    MQ-135 VCC      Fan (+) red
                    MQ-135 GND─┐    Fan (−) black ──┬── Collector (C)
   A0 ──────────── MQ-135 AO   │                    │   2N2222
                               │    1N4007 across fan│   (flat side facing you:
   Pin 9 ──[1 kΩ]──────────────┼───────────── Base (B)   E  B  C)
                               │                    │
   GND ────────────────────────┴────────────── Emitter (E)

   Diode: stripe end to the fan's (+) wire, other end to the fan's (−) wire.
```

## How the code works (`sniffer/sniffer.ino`)
1. **Warm-up (2 min):** the sensor's heater gets up to temperature. The built-in LED blinks slowly.
2. **Calibrate (30 s):** it averages the reading in clean air and stores it as the **baseline**. Fast blink. Make sure only fresh food is nearby.
3. **Watch:** every second it compares the smoothed reading to the baseline:
   | Reading vs baseline | Level | Fan |
   |---|---|---|
   | under 1.15× | fresh | slow (keeps air moving across the sensor) |
   | 1.15–1.4× | watch | slow |
   | over 1.4× | spoiling | full speed, LED on |
4. It prints a line like `{"raw":318,"base":251,"ratio":1.27,"level":"watch","fan":110,"state":"ready"}` over USB.
5. Sending `r` re-learns the baseline (after cleaning the drawer, for example).

Open **Tools → Serial Monitor** (9600 baud) in the Arduino IDE to watch the numbers. Then tune `WATCH_AT` and `SPOIL_AT` with real food.

## Connecting it to the app (next step)
Chrome and Edge on a laptop can read the Arduino directly with the **Web Serial API**, with no server and no Wi-Fi. The plan:
- A **Connect sensor** button in the sidebar. Chrome asks which USB device to use.
- A small **sensor panel** on the Fridge page: live level (fresh / watch / spoiling), the ratio, and a 5-minute line chart.
- When it hits **spoiling**: a notice ("Something in the crisper is going off. Check strawberries and spinach first.") listing crisper items in order of their estimated expiry, and their "Use first" ranking goes up.
- A **simulate** switch so the demo still works if the hardware fails on stage.

Web Serial doesn't work on phones, so the sensor is a laptop/desktop demo.

## 2-minute demo
1. The sniffer sits next to a bowl of fresh apples: app shows **fresh**, fan turns slowly.
2. Put an overripe banana or cut fruit that's been out for a day next to it. Within a minute or two it moves to **watch**, then **spoiling**: the fan speeds up and the app shows the alert.
3. **Backup if the fruit is too slow:** a dab of hand sanitizer on a tissue. It's alcohol, one of the gases fermenting fruit gives off, and triggers the sensor in seconds. Say so honestly if judges ask.

## Time plan for the hackathon
| Task | Time |
|---|---|
| Wire it on a breadboard, upload the sketch, check numbers in Serial Monitor | 30–45 min |
| Tune thresholds with real fruit | 20 min |
| App: Connect button + sensor panel + alert | ~1 h (I can write this) |
| Box it up neatly (container, fan, holes, cable out the side) | 20 min |

## Safety
- Everything is 5 V USB power. Don't open or wire into the real fridge's electronics.
- The MQ sensor's heater gets warm. Don't let it touch plastic food bags.
- Keep the board out of drips. Put it in its own container if it goes inside the fridge.

/*
  SpoilSpecter: spoilage sniffer
  Arduino Uno / Nano + MQ-135 gas sensor module + small 5 V DC fan (switched by a transistor).

  What it does
  - Learns a "clean air" baseline after the sensor warms up.
  - Runs the fan slowly so air keeps moving across the sensor (steadier readings).
  - When the gas level rises well above the baseline (ripening / rotting produce releases
    alcohols, ammonia and other gases), it runs the fan at full speed and reports "spoiling".
  - Prints one JSON line per second over USB so the SpoilSpecter web app can read it
    (Chrome/Edge Web Serial), e.g.
      {"raw":318,"base":251,"ratio":1.27,"level":"watch","fan":110,"state":"ready"}

  Wiring (see SNIFFER.md for a diagram)
  - MQ-135 module: VCC -> 5V, GND -> GND, AO -> A0
  - Fan: red (+) -> 5V, black (-) -> transistor collector/drain
  - Transistor: emitter/source -> GND, base/gate -> pin 9 through a 1 kΩ resistor
  - Diode (1N4007) across the fan: stripe (cathode) to the fan's + side
  - Optional status LED on pin 13 (built-in)

  Untested starting point: adjust the thresholds after watching real readings.
*/

const int SENSOR_PIN = A0;
const int FAN_PIN = 9;          // PWM pin
const int LED_PIN = 13;

const unsigned long WARMUP_MS = 120000UL;    // 2 min heater warm-up (new sensors drift more for the first day)
const unsigned long BASELINE_MS = 30000UL;   // then 30 s of clean air to learn the baseline

// Thresholds as a ratio of reading / baseline. Tune these with real food.
const float WATCH_AT = 1.15;     // something is ripening
const float SPOIL_AT = 1.40;     // something is going off
const float HYSTERESIS = 0.05;   // stops flickering between levels

const int FAN_IDLE = 110;        // 0-255, slow sampling airflow (raise it if your fan doesn't start)
const int FAN_MAX = 255;

float smooth = 0;                // exponential moving average of the raw reading
float baseline = 0;
long baselineSum = 0;
int baselineCount = 0;
int level = 0;                   // 0 fresh, 1 watch, 2 spoiling
unsigned long startMs;
unsigned long lastPrint = 0;

void setup() {
  pinMode(FAN_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  startMs = millis();
  smooth = analogRead(SENSOR_PIN);
  analogWrite(FAN_PIN, FAN_IDLE);
}

// The app can send "r" to re-learn the baseline (e.g. after cleaning the drawer).
void checkCommands() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 'r') {
      startMs = millis() - WARMUP_MS;   // skip warm-up, redo baseline
      baseline = 0; baselineSum = 0; baselineCount = 0; level = 0;
    }
  }
}

void loop() {
  checkCommands();
  smooth = smooth * 0.9 + analogRead(SENSOR_PIN) * 0.1;   // smooth out noise
  unsigned long t = millis() - startMs;
  const char* state;

  if (t < WARMUP_MS) {
    state = "warming";
    analogWrite(FAN_PIN, FAN_IDLE);
    digitalWrite(LED_PIN, (millis() / 500) % 2);           // slow blink while warming
  } else if (t < WARMUP_MS + BASELINE_MS) {
    state = "calibrating";
    baselineSum += (long)smooth; baselineCount++;
    baseline = (float)baselineSum / baselineCount;
    digitalWrite(LED_PIN, (millis() / 150) % 2);           // fast blink while calibrating
  } else {
    state = "ready";
    float ratio = smooth / max(baseline, 1.0f);
    if (level < 2 && ratio >= SPOIL_AT) level = 2;
    else if (level == 2 && ratio < SPOIL_AT - HYSTERESIS) level = ratio >= WATCH_AT ? 1 : 0;
    else if (level == 0 && ratio >= WATCH_AT) level = 1;
    else if (level == 1 && ratio < WATCH_AT - HYSTERESIS) level = 0;

    analogWrite(FAN_PIN, level == 2 ? FAN_MAX : FAN_IDLE);
    digitalWrite(LED_PIN, level == 2 ? HIGH : LOW);
  }

  if (millis() - lastPrint >= 1000) {
    lastPrint = millis();
    float ratio = baseline > 0 ? smooth / baseline : 0;
    const char* names[] = { "fresh", "watch", "spoiling" };
    Serial.print("{\"raw\":");    Serial.print((int)smooth);
    Serial.print(",\"base\":");   Serial.print((int)baseline);
    Serial.print(",\"ratio\":");  Serial.print(ratio, 2);
    Serial.print(",\"level\":\""); Serial.print(names[level]);
    Serial.print("\",\"fan\":");  Serial.print(level == 2 ? FAN_MAX : FAN_IDLE);
    Serial.print(",\"state\":\""); Serial.print(state);
    Serial.println("\"}");
  }
  delay(50);
}

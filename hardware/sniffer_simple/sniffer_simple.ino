/*
  SpoilSpecter: spoilage sniffer, FIRST-TIMER VERSION
  Parts: Arduino Uno, MQ-135 gas sensor module, 5 V relay module, your fan.

  What it does: reads the gas sensor. If the air smells "off", it turns the fan on.
  It prints the number every half second, so you can watch it in Tools > Serial Monitor (9600 baud).

  Wires (all just jumper wires, no breadboard needed):
    Sensor  VCC -> 5V    GND -> GND    AO -> A0
    Relay   VCC -> 5V    GND -> GND    IN -> pin 7
    Fan     5V -> relay COM    relay NO -> fan red    fan black -> GND
            (the relay is a switch between 5V and the fan; share 5V with a breadboard rail)
*/

const int SENSOR = A0;
const int RELAY = 7;
int threshold;                     // learned at startup

void setup() {
  Serial.begin(9600);
  pinMode(RELAY, OUTPUT);
  digitalWrite(RELAY, LOW);        // fan off. If your relay is "active-low" and the fan is ON now, swap HIGH and LOW below.

  Serial.println("Warming up the sensor for 60 seconds...");
  delay(60000);                    // the sensor's heater needs to warm up

  long total = 0;                  // learn what "fresh air" reads
  for (int i = 0; i < 20; i++) { total += analogRead(SENSOR); delay(100); }
  int fresh = total / 20;
  threshold = fresh + 60;          // "off" = 60 above fresh. Change 60 if it's too sensitive or not enough.
  Serial.print("Fresh air reads "); Serial.print(fresh);
  Serial.print(". Fan turns on above "); Serial.println(threshold);
}

void loop() {
  int value = analogRead(SENSOR);
  bool spoiling = value > threshold;
  digitalWrite(RELAY, spoiling ? HIGH : LOW);

  Serial.println(value);           // just the number, one per line
  delay(500);
}

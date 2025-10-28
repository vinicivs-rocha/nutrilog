#include <Arduino.h>
#include <HX711_ADC.h>
#include <FastAccelStepper.h>

void Update();
void filters();
void Process();
void dataReadyISR();
void processSerialCommands();

FastAccelStepperEngine engine;
FastAccelStepper *stepperX;
long max_speed = 1500;
bool runallowed = false;

HX711_ADC LoadCell(11, 12);

int state = 0;
float setpoint = 0.0;
float current_weight = 0.0; // Gross weight
unsigned long timer = 0;
float med_speed = max_speed / 3;
float low_speed = max_speed / 10;
float very_low_speed = max_speed / 20;
float ultra_low_speed = max_speed / 30;

// Serial command variables
String inputString = "";
boolean stringComplete = false;
boolean auto_mode = false;
unsigned long t, z;
unsigned long lastProcessLog = 0;
unsigned long lastWeightLog = 0;
unsigned long lastLoopLog = 0;

volatile boolean newDataReady = false;

String current_status = "Init";

// Function to map internal states to parser-compatible states
String getParserState() {
  switch (state) {
    case 0: return "IDLE";
    case 1: case 2: return "TARING";  // Taring and waiting for taring
    case 4: case 41: case 50: case 51: case 52: case 60: case 61: case 62: case 70: case 71: case 72: return "DISPENSING";
    case 100: case 101: case 102: case 103: case 104: case 106: return "CALIBRATING";  // Calibration
    default: return "ERROR";
  }
}

// New variables for calibration
float grams_per_step = 0.0001; // Default initial value (adjust after tests)
const int calib_steps = 400; // Number of steps for calibration
float initial_weight = 0.0;
bool calibration_done = false;
int calib_count = 0;
float calib_sums = 0.0;

// For optimized serial output
static String last_current_status = "";

void setup() {
  Serial.begin(57600);
  Serial.println("Setup started");

  // Serial communication setup
  inputString.reserve(50);

  Serial.println("System: Initializing...");

  float calValue = 36160;
  LoadCell.begin();
  Serial.println("LoadCell.begin() done");

  long stabilisingtime = 2000;
  LoadCell.start(stabilisingtime);
  if (LoadCell.getTareTimeoutFlag()) {
    Serial.println("Tare timeout");
  } else {
    LoadCell.setCalFactor(calValue);
    Serial.println("Calibration set");
  }

  unsigned long startTime = millis();
  while (!LoadCell.update() && millis() - startTime < 5000);  // Timeout after 5 seconds
  if (millis() - startTime >= 5000) {
    Serial.println("Timeout waiting for LoadCell update");
  } else {
    Serial.println("LoadCell.update() successful");
  }

  Serial.println("Setup completed successfully");

  engine = FastAccelStepperEngine();
  engine.init();
  stepperX = engine.stepperConnectToPin(6);  // STEP pin on D6
  if (stepperX == NULL) {
    Serial.println("Error connecting stepper");
  } else {
    stepperX->setDirectionPin(4);
    stepperX->setEnablePin(2, true); // low active
    stepperX->setAutoEnable(true);
    stepperX->setSpeedInHz(max_speed);
    stepperX->setAcceleration(150000);  // Reduced to 150000 for more precision and less overshoot
    Serial.println("FastAccelStepper initialized on pin 6");

    attachInterrupt(digitalPinToInterrupt(11), dataReadyISR, FALLING);
    Serial.println("Interrupt attached");

    Serial.println("Setup completed");
    z = millis();  // Initialize z so that Update starts immediately
  }
}

void dataReadyISR() {
  if (LoadCell.update()) {
    newDataReady = 1;
  }
}

void filters() {
  if (newDataReady) {
    if (millis() > t) {
      float loadcelldata = LoadCell.getData();
      current_weight = loadcelldata;  // Raw value without filter
      newDataReady = 0;
      t = millis();
      if (millis() > lastWeightLog + 1000) {  // Log weight every 1s
        Serial.print("WEIGHT:");
        Serial.println(current_weight, 3);
        lastWeightLog = millis();
      }
    }
  }

  // Process serial commands
  processSerialCommands();
}

void processSerialCommands() {
  while (Serial.available()) {
    char inChar = (char)Serial.read();
    
    if (inChar == '\n') {
      stringComplete = true;
    } else {
      inputString += inChar;
    }
  }

  if (stringComplete) {
    inputString.trim();
    
    if (inputString == "start") {
      if (state == 0) {
        state = 1;
        Serial.println("ACK:start");
      } else {
        Serial.println("ERR:BUSY");
      }
    }
    else if (inputString == "stop") {
      runallowed = false;
      stepperX->stopMove();
      state = 0;
      current_status = "Stopped";
      Serial.println("ACK:stop");
    }
    else if (inputString == "tare") {
      LoadCell.tare();
      runallowed = false;
      stepperX->stopMove();
      state = 0;
      current_status = "Tare/Reset";
      calibration_done = false;
      Serial.println("ACK:tare");
    }
    else if (inputString == "calib") {
      LoadCell.tare();
      state = 100;
      current_status = "Calib";
      Serial.println("ACK:calib");
    }
    else if (inputString.startsWith("TARGET:")) {
      float newSetpoint = inputString.substring(7).toFloat();
      if (newSetpoint >= 0 && newSetpoint <= 100) {
        setpoint = newSetpoint;
        Serial.println("ACK:TARGET");
        Serial.print("TARGET:");
        Serial.println(setpoint, 3);
      } else {
        Serial.println("ERR:INVALID_VALUE");
      }
    }
    else if (inputString == "auto1") {
      auto_mode = true;
      Serial.println("ACK:auto1");
    }
    else if (inputString == "auto0") {
      auto_mode = false;
      Serial.println("ACK:auto0");
    }
    else if (inputString == "stat") {
      Serial.print("STATE:");
      Serial.println(getParserState());
      Serial.print("WEIGHT:");
      Serial.println(current_weight, 3);
      Serial.print("TARGET:");
      Serial.println(setpoint, 3);
      if (stepperX->isRunning()) {
        float current_speed = stepperX->getCurrentSpeedInMilliHz() / 1000.0;
        float rate = (current_speed * grams_per_step);
        Serial.print("RATE:");
        Serial.println(rate, 3);
      }
    }
    else if (inputString == "help") {
      Serial.println("start,stop,tare,calib,TARGET:<val>,auto1,auto0,stat,help");
    }
    else {
      Serial.println("ERR:UNKNOWN_COMMAND");
    }
    
    inputString = "";
    stringComplete = false;
  }
}

void Process() {
  if (millis() > lastProcessLog + 2000) {  // Log state every 2 seconds
    Serial.print("Current state ");
    Serial.print(state);
    Serial.print(" - ");
    Serial.println(current_status);
    lastProcessLog = millis();
  }

  float fast_pct = min(0.95f, max(0.80f, 0.80f + (setpoint / 3.0f) * 0.15f));
  float med_pct = 0.97f;
  float slow_pct = 0.995f;
  float tolerance = 0.005f;

  switch (state) {
    case 0: // Waiting
      current_status = "Wait" + String(auto_mode ? "A" : "");
      if (auto_mode && current_weight > -0.5) {
        state = 1;
        Serial.println("Process starting (auto mode)");
      }
      break;

    case 1: // Taring
      current_status = "Tare";
      LoadCell.tare();
      timer = millis() + 2000;
      state = 2;
      Serial.println("Taring in progress");
      break;

    case 2: // Waiting for taring to finish
      if (LoadCell.getTareStatus() || millis() > timer) {
        state = 4;  // Calibration is now separate, go directly to dosing
        Serial.println("Taring finished, proceeding to dosing (calib separate)");
      }
      break;

    case 4: { // Fast dosing estimated up to fast_pct
      current_status = "Fast";
      float target_fast = setpoint * fast_pct;
      float remaining_grams = target_fast - current_weight;
      long estimated_steps = (long)(remaining_grams / grams_per_step);
      long fast_speed = (setpoint < 0.5) ? max_speed / 2 : max_speed;
      if (current_weight >= target_fast) {
        stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;
        state = 41;
      } else if (estimated_steps > 0) {
        stepperX->setSpeedInHz(fast_speed);
        stepperX->move(estimated_steps);
        runallowed = true;
        Serial.println("Estimated steps to fast_pct: " + String(estimated_steps));
      }
      if (!stepperX->isRunning() || current_weight >= target_fast) {
        stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;  // Longer stabilization
        state = 41;
      }
      break;
    }

    case 41: // Stabilization after fast
      if (millis() > timer) {
        state = 50;
        Serial.println("Stabilization after fast finished, proceeding to med slow");
      }
      break;

    case 50: { // Med slow burst
      current_status = "MedSlw";
      if (current_weight >= setpoint * med_pct) {
        state = 60;
        break;
      }
      float remaining = setpoint * med_pct - current_weight;
      if (remaining <= 0) {
        state = 60;
        break;
      }
      long burst_steps = (long)(remaining / grams_per_step * 0.8);
      burst_steps = max(5L, min(20L, burst_steps));
      stepperX->setSpeedInHz(med_speed);
      stepperX->move(burst_steps);
      runallowed = true;
      state = 51;
      break;
    }

    case 51: // Wait after med burst
      current_status = "MedSlw";
      if (stepperX->isRunning()) {
        break;
      }
      runallowed = false;
      timer = millis() + 300;
      state = 52;
      break;

    case 52: // Stab after med
      current_status = "MedSlw";
      if (millis() > timer) {
        state = 50;
      }
      break;

    case 60: { // Slow burst
      current_status = "Slow";
      if (current_weight >= setpoint * slow_pct) {
        state = 70;
        break;
      }
      float remaining_slow = setpoint * slow_pct - current_weight;
      if (remaining_slow <= 0) {
        state = 70;
        break;
      }
      long burst_steps_slow = (long)(remaining_slow / grams_per_step * 0.8);
      burst_steps_slow = max(3L, min(10L, burst_steps_slow));
      stepperX->setSpeedInHz(low_speed);
      stepperX->move(burst_steps_slow);
      runallowed = true;
      state = 61;
      break;
    }

    case 61: // Wait after slow burst
      current_status = "Slow";
      if (stepperX->isRunning()) {
        break;
      }
      runallowed = false;
      timer = millis() + 400;
      state = 62;
      break;

    case 62: // Stab after slow
      current_status = "Slow";
      if (millis() > timer) {
        state = 60;
      }
      break;

    case 70: { // Very slow burst
      current_status = "VSlow";
      if (current_weight >= setpoint - tolerance) {
        state = 0;
        Serial.println("Weight reached, back to waiting");
        break;
      }
      float remaining_vslow = setpoint - tolerance - current_weight;
      if (remaining_vslow <= 0) {
        state = 0;
        break;
      }
      long burst_steps_vslow = (long)(remaining_vslow / grams_per_step * 0.8);
      burst_steps_vslow = max(1L, min(5L, burst_steps_vslow));
      stepperX->setSpeedInHz(very_low_speed);
      stepperX->move(burst_steps_vslow);
      runallowed = true;
      state = 71;
      break;
    }

    case 71: // Wait after vslow burst
      current_status = "VSlow";
      if (stepperX->isRunning()) {
        break;
      }
      runallowed = false;
      timer = millis() + 500;
      state = 72;
      break;

    case 72: // Stab after vslow
      current_status = "VSlow";
      if (millis() > timer) {
        state = 70;
      }
      break;

    // Standalone calibration (separate, via long press TARE)
    case 100: // Taring for standalone calib
      current_status = "Tare Calib";
      LoadCell.tare();
      timer = millis() + 2000;
      calib_count = 0;
      calib_sums = 0.0;
      state = 101;
      Serial.println("Taring for standalone calibration");
      break;

    case 101: // Waiting for calib taring to finish
      if (LoadCell.getTareStatus() || millis() > timer) {
        state = 102;
        Serial.println("Calib taring finished");
      }
      break;

    case 102: // Executing standalone calibration burst
      initial_weight = current_weight;
      stepperX->setSpeedInHz(max_speed);
      stepperX->move(calib_steps);
      runallowed = true;
      timer = millis() + 5000;
      state = 103;
      Serial.println("Calibration burst started: " + String(calib_steps) + " steps, count: " + String(calib_count + 1));
      break;

    case 103: // Waiting for move end + stabilization
      if (!stepperX->isRunning() || millis() > timer) {
        runallowed = false;
        timer = millis() + 500;  // Waiting for stabilization
        state = 104;
      }
      break;

    case 104: // Measurement after stabilization
      if (millis() > timer) {
        float delta_weight = current_weight - initial_weight;
        if (delta_weight > 0) {
          calib_sums += delta_weight / calib_steps;
          Serial.print("Burst done, grams/step = ");
          Serial.println(delta_weight / calib_steps, 6);
        } else {
          Serial.println("Burst failed: no weight change");
        }
        calib_count++;
        if (calib_count < 3) {
          timer = millis() + 500;  // Extra stabilization before next burst
          state = 106;
        } else {
          grams_per_step = calib_sums / 3.0;
          Serial.print("Calibration average grams/step = ");
          Serial.println(grams_per_step, 6);
          calibration_done = true;
          state = 0;  // Reset to waiting
          current_status = "Wait";
          Serial.println("Calibration finished, back to waiting");
        }
      }
      break;

    case 106: // Extra stabilization before next burst
      if (millis() > timer) {
        state = 102;
      }
      break;
  }
}

void loop() {
  filters();
  Process();
  Update();
  // Log to confirm the loop is running, every 5s to reduce
  if (millis() > lastLoopLog + 5000) {
    Serial.println("Loop is running");
    lastLoopLog = millis();
  }
}

void Update() {
  if (millis() > z + 1000) {  // Update every 1 second
    // Send parser-compatible status updates
    Serial.print("STATE:");
    Serial.println(getParserState());
    
    // Send weight update
    Serial.print("WEIGHT:");
    Serial.println(current_weight, 3);
    
    // Send target if set
    if (setpoint > 0) {
      Serial.print("TARGET:");
      Serial.println(setpoint, 3);
    }
    
    // Send rate if dispensing
    if (stepperX->isRunning()) {
      float current_speed = stepperX->getCurrentSpeedInMilliHz() / 1000.0;
      float rate = (current_speed * grams_per_step);
      Serial.print("RATE:");
      Serial.println(rate, 3);
    }
    
    // Send calibration warning if needed
    if (!calibration_done && state == 0) {
      Serial.println("ERR:CALIBRATION_NEEDED");
    }
    
    z = millis();
  }
}
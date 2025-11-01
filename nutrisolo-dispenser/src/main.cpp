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
const uint16_t max_speed = 1500;
bool runallowed = false;

// Direction pin configuration
// If motor rotates in wrong direction, change FORWARD_DIRECTION to HIGH (or invert setDirectionPin parameter)
const uint8_t DIRECTION_PIN = 8;
const bool FORWARD_DIRECTION = HIGH; // LOW = forward/dispensing, HIGH = reverse

HX711_ADC LoadCell(3, 4);

uint8_t state = 0;
float setpoint = 0.0;
float current_weight = 0.0;
float filtered_weight = 0.0;
float last_weight = 0.0;
uint32_t timer = 0;
uint32_t last_significant_change = 0;
const uint16_t med_speed = max_speed / 3;
const uint16_t low_speed = max_speed / 10;
const uint16_t very_low_speed = max_speed / 20;
const uint16_t ultra_low_speed = max_speed / 30;

// Burst timing configuration
const uint32_t BURST_DURATION_MS = 2000; // 2 seconds of dispensing per burst

// Serial command variables - using char array instead of String
char inputBuffer[32];
uint8_t inputIndex = 0;
bool stringComplete = false;
bool auto_mode = false;
uint32_t t, z;
uint32_t lastProcessLog = 0;
uint32_t lastWeightLog = 0;
uint32_t lastLoopLog = 0;

volatile bool newDataReady = false;

// Status strings as const char* to save memory
const char* current_status = "Init";

// Calibration variables
float grams_per_step = 0.0001;
const uint16_t calib_steps = 400;
float initial_weight = 0.0;
bool calibration_done = false;
uint8_t calib_count = 0;
float calib_sums = 0.0;

// Function to map internal states to parser-compatible states
const char* getParserState() {
  if (!calibration_done && state == 0) {
    return "CALIBRATION_NEEDED";
  }
  switch (state) {
    case 0: return "IDLE";
    case 1: case 2: return "TARING";
    case 4: case 40: case 41: case 50: case 51: case 52: case 60: case 61: case 62: case 70: case 71: case 72: return "DISPENSING";
    case 100: case 101: case 102: case 103: case 104: case 106: return "CALIBRATING";
    default: return "ERROR";
  }
}

// Helper function to ensure correct direction before movement
// This must be called before every move() to prevent reverse direction
void ensureForwardDirection() {
  if (stepperX) {
    // Force direction pin to forward direction
    digitalWrite(DIRECTION_PIN, FORWARD_DIRECTION);
  }
}

void setup() {
  Serial.begin(57600);
  
  // Initialize input buffer
  memset(inputBuffer, 0, sizeof(inputBuffer));
  
  // LoadCell setup
  const float calValue = 375.0f;
  LoadCell.begin();
  LoadCell.start(2000);
  
  // Set data rate to 10Hz for better stability
  LoadCell.setSamplesInUse(32); // More samples for better averaging
  
  if (!LoadCell.getTareTimeoutFlag()) {
    LoadCell.setCalFactor(calValue);
  }
  
  // Wait for LoadCell update with timeout
  // uint32_t startTime = millis();
  while (!LoadCell.update());

  // Initialize FastAccelStepper
  engine = FastAccelStepperEngine();
  engine.init();
  
  // Configure direction pin BEFORE connecting stepper
  pinMode(DIRECTION_PIN, OUTPUT);
  digitalWrite(DIRECTION_PIN, FORWARD_DIRECTION); // Set initial direction (forward/dispensing direction)
  
  stepperX = engine.stepperConnectToPin(9);
  
  if (stepperX != NULL) {
    // Configure direction pin: false = LOW means forward, true = HIGH means forward
    // If motor rotates backwards, invert this: use !FORWARD_DIRECTION
    stepperX->setDirectionPin(DIRECTION_PIN, (FORWARD_DIRECTION == HIGH));
    stepperX->setEnablePin(7, true);
    stepperX->setAutoEnable(true);
    stepperX->setSpeedInHz(max_speed);
    stepperX->setAcceleration(150000);
    
    attachInterrupt(digitalPinToInterrupt(3), dataReadyISR, FALLING);
    z = millis();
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
      current_weight = LoadCell.getData();
      
      // Detect significant weight changes (quick response)
      const float significant_threshold = 0.3f; // grams - reduced for better sensitivity
      const uint32_t stability_time = 500; // ms - reduced for faster filtering
      
      if (abs(current_weight - last_weight) > significant_threshold) {
        // Significant change detected - use raw weight immediately
        filtered_weight = current_weight;
        last_significant_change = millis();
      } else if (millis() - last_significant_change > stability_time) {
        // Weight has been stable for a while - apply stronger filtering for noise reduction
        const float alpha = 0.15f; // Stronger filtering for stable readings
        filtered_weight = alpha * current_weight + (1.0f - alpha) * filtered_weight;
      }
      
      // Apply dead zone to eliminate small oscillations near zero
      const float dead_zone = 0.05f; // grams - reduced for better sensitivity
      if (abs(filtered_weight) < dead_zone) {
        filtered_weight = 0.0f;
      }
      
      // Round to 2 decimal places to reduce display oscillation
      filtered_weight = round(filtered_weight * 100.0f) / 100.0f;
      
      last_weight = current_weight;
      
      newDataReady = false;
      t = millis();
      if (millis() > lastWeightLog + 1000) {
        Serial.print(F("WEIGHT:"));
        Serial.println(filtered_weight, 3);
        lastWeightLog = millis();
      }
    }
  }

  processSerialCommands();
}

void processSerialCommands() {
  while (Serial.available() && inputIndex < sizeof(inputBuffer) - 1) {
    char inChar = Serial.read();
    
    if (inChar == '\n' || inChar == '\r') {
      inputBuffer[inputIndex] = '\0';
      stringComplete = true;
    } else {
      inputBuffer[inputIndex++] = inChar;
    }
  }

  if (stringComplete) {
    // Trim whitespace
    while (inputIndex > 0 && (inputBuffer[inputIndex-1] == ' ' || inputBuffer[inputIndex-1] == '\t')) {
      inputBuffer[--inputIndex] = '\0';
    }
    
    if (strcmp(inputBuffer, "START") == 0) {
      if (state == 0) {
        state = 1;
        Serial.println(F("ACK:START"));
      } else {
        Serial.println(F("ERR:BUSY"));
      }
    }
    else if (strcmp(inputBuffer, "STOP") == 0) {
      runallowed = false;
      if (stepperX) stepperX->stopMove();
      state = 0;
      current_status = "Stopped";
      Serial.println(F("ACK:STOP"));
    }
    else if (strcmp(inputBuffer, "TARE") == 0) {
      LoadCell.tare();
      runallowed = false;
      if (stepperX) stepperX->stopMove();
      state = 0;
      current_status = "Tare/Reset";
      Serial.println(F("ACK:TARE"));
    }
    else if (strcmp(inputBuffer, "CALIBRATE") == 0) {
      LoadCell.tare();
      state = 100;
      current_status = "Calib";
      Serial.println(F("ACK:CALIBRATE"));
    }
    else if (strncmp(inputBuffer, "TARGET:", 7) == 0) {
      float newSetpoint = atof(inputBuffer + 7);
      if (newSetpoint >= 0 && newSetpoint <= 100) {
        setpoint = newSetpoint;
        Serial.println(F("ACK:TARGET"));
        Serial.print(F("TARGET:"));
        Serial.println(setpoint, 3);
      } else {
        Serial.println(F("ERR:INVALID_VALUE"));
      }
    }
    else if (strcmp(inputBuffer, "auto1") == 0) {
      auto_mode = true;
      Serial.println(F("ACK:auto1"));
    }
    else if (strcmp(inputBuffer, "auto0") == 0) {
      auto_mode = false;
      Serial.println(F("ACK:auto0"));
    }
    else if (strcmp(inputBuffer, "stat") == 0) {
      Serial.print(F("STATE:"));
      Serial.println(getParserState());
      Serial.print(F("WEIGHT:"));
      Serial.println(filtered_weight, 3);
      Serial.print(F("TARGET:"));
      Serial.println(setpoint, 3);
      if (stepperX && stepperX->isRunning()) {
        float current_speed = stepperX->getCurrentSpeedInMilliHz() / 1000.0f;
        float rate = current_speed * grams_per_step;
        Serial.print(F("RATE:"));
        Serial.println(rate, 3);
      }
    }
    else if (strcmp(inputBuffer, "help") == 0) {
      Serial.println(F("start,stop,tare,calib,TARGET:<val>,auto1,auto0,stat,help"));
    }
    else {
      Serial.println(F("ERR:UNKNOWN_COMMAND"));
    }
    
    // Reset buffer
    inputIndex = 0;
    inputBuffer[0] = '\0';
    stringComplete = false;
  }
}

void Process() {
  if (millis() > lastProcessLog + 2000) {
    lastProcessLog = millis();
  }

  // Pre-calculate percentages as constants
  const float fast_pct = min(0.95f, max(0.80f, 0.80f + (setpoint / 3.0f) * 0.15f));
  const float med_pct = 0.97f;
  const float slow_pct = 0.995f;
  const float tolerance = 0.005f;

  switch (state) {
    case 0: // Waiting
      current_status = auto_mode ? "WaitA" : "Wait";
      if (auto_mode && filtered_weight > -0.5) {
        state = 1;
      }
      break;

    case 1: // Taring
      current_status = "Tare";
      LoadCell.tare();
      timer = millis() + 2000;
      state = 2;
      break;

    case 2: // Waiting for taring to finish
      if (LoadCell.getTareStatus() || millis() > timer) {
        state = 4;
      }
      break;

    case 4: { // Fast dosing with 2s bursts up to fast_pct
      current_status = "Fast";
      float target_fast = setpoint * fast_pct;
      
      if (filtered_weight >= target_fast) {
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;
        state = 41;
      } else if (stepperX && !stepperX->isRunning()) {
        // Start a 2 second burst
        uint16_t fast_speed = (setpoint < 0.5f) ? max_speed / 2 : max_speed;
        // Calculate steps for 2 seconds at current speed
        int32_t burst_steps = (int32_t)((fast_speed * BURST_DURATION_MS) / 1000);
        ensureForwardDirection();
        stepperX->setSpeedInHz(abs(fast_speed));
        stepperX->move(abs(burst_steps));
        runallowed = true;
        timer = millis() + BURST_DURATION_MS; // Timer to stop after 2 seconds
        state = 40; // Move to waiting state during burst
      }
      break;
    }

    case 40: // Waiting during fast burst (2 seconds)
      current_status = "Fast";
      if (filtered_weight >= setpoint * fast_pct) {
        // Target reached during burst, stop immediately
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;
        state = 41;
      } else if (millis() >= timer) {
        // 2 seconds elapsed, stop and wait for stabilization
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;
        state = 41;
      }
      break;

    case 41: // Stabilization after fast
      if (millis() > timer) {
        state = 50;
      }
      break;

    case 50: { // Med slow burst (2 seconds)
      current_status = "MedSlw";
      if (filtered_weight >= setpoint * med_pct) {
        state = 60;
        break;
      }
      if (stepperX && !stepperX->isRunning()) {
        // Start a 2 second burst
        // Calculate steps for 2 seconds at med speed
        int32_t burst_steps = (int32_t)((med_speed * BURST_DURATION_MS) / 1000);
        ensureForwardDirection();
        stepperX->setSpeedInHz(abs(med_speed));
        stepperX->move(abs(burst_steps));
        runallowed = true;
        timer = millis() + BURST_DURATION_MS; // Timer to stop after 2 seconds
        state = 51; // Move to waiting state during burst
      }
      break;
    }

    case 51: // Wait during med burst (2 seconds)
      current_status = "MedSlw";
      if (filtered_weight >= setpoint * med_pct) {
        // Target reached during burst, stop immediately
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 300;
        state = 52;
      } else if (millis() >= timer) {
        // 2 seconds elapsed, stop and wait for stabilization
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 300;
        state = 52;
      }
      break;

    case 52: // Stab after med
      current_status = "MedSlw";
      if (millis() > timer) {
        state = 50;
      }
      break;

    case 60: { // Slow burst (2 seconds)
      current_status = "Slow";
      if (filtered_weight >= setpoint * slow_pct) {
        state = 70;
        break;
      }
      if (stepperX && !stepperX->isRunning()) {
        // Start a 2 second burst
        // Calculate steps for 2 seconds at low speed
        int32_t burst_steps_slow = (int32_t)((low_speed * BURST_DURATION_MS) / 1000);
        ensureForwardDirection();
        stepperX->setSpeedInHz(abs(low_speed));
        stepperX->move(abs(burst_steps_slow));
        runallowed = true;
        timer = millis() + BURST_DURATION_MS; // Timer to stop after 2 seconds
        state = 61; // Move to waiting state during burst
      }
      break;
    }

    case 61: // Wait during slow burst (2 seconds)
      current_status = "Slow";
      if (filtered_weight >= setpoint * slow_pct) {
        // Target reached during burst, stop immediately
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 400;
        state = 62;
      } else if (millis() >= timer) {
        // 2 seconds elapsed, stop and wait for stabilization
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 400;
        state = 62;
      }
      break;

    case 62: // Stab after slow
      current_status = "Slow";
      if (millis() > timer) {
        state = 60;
      }
      break;

    case 70: { // Very slow burst (2 seconds)
      current_status = "VSlow";
      if (filtered_weight >= setpoint - tolerance) {
        state = 0;
        Serial.println(F("Weight reached, back to waiting"));
        break;
      }
      if (stepperX && !stepperX->isRunning()) {
        // Start a 2 second burst
        // Calculate steps for 2 seconds at very low speed
        int32_t burst_steps_vslow = (int32_t)((very_low_speed * BURST_DURATION_MS) / 1000);
        ensureForwardDirection();
        stepperX->setSpeedInHz(abs(very_low_speed));
        stepperX->move(abs(burst_steps_vslow));
        runallowed = true;
        timer = millis() + BURST_DURATION_MS; // Timer to stop after 2 seconds
        state = 71; // Move to waiting state during burst
      }
      break;
    }

    case 71: // Wait during vslow burst (2 seconds)
      current_status = "VSlow";
      if (filtered_weight >= setpoint - tolerance) {
        // Target reached during burst, stop immediately
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;
        state = 72;
      } else if (millis() >= timer) {
        // 2 seconds elapsed, stop and wait for stabilization
        if (stepperX) stepperX->stopMove();
        runallowed = false;
        timer = millis() + 500;
        state = 72;
      }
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
      break;

    case 101: // Waiting for calib taring to finish
      if (LoadCell.getTareStatus() || millis() > timer) {
        state = 102;
      }
      break;

    case 102: // Executing standalone calibration burst
      initial_weight = filtered_weight;
      ensureForwardDirection();
      stepperX->setSpeedInHz(abs(max_speed));
      stepperX->move(abs(calib_steps));
      runallowed = true;
      timer = millis() + 5000;
      state = 103;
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
        float delta_weight = filtered_weight - initial_weight;
        if (delta_weight > 0) {
          calib_sums += delta_weight / calib_steps;
        }
        calib_count++;
        if (calib_count < 3) {
          timer = millis() + 500;  // Extra stabilization before next burst
          state = 106;
        } else {
          grams_per_step = calib_sums / 3.0;
          Serial.print(F("Calibration average grams/step = "));
          Serial.println(grams_per_step, 6);
          calibration_done = true;
          state = 0;
          current_status = "Wait";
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
}

void Update() {
  if (millis() > z + 1000) {  // Update every 1 second    
    Serial.print(F("STATE:"));
    Serial.println(getParserState());
    
    if (stepperX && stepperX->isRunning()) {
      float current_speed = stepperX->getCurrentSpeedInMilliHz() / 1000.0f;
      float rate = current_speed * grams_per_step;
      Serial.print(F("RATE:"));
      Serial.println(rate, 3);
    }
    
    z = millis();
  }
}
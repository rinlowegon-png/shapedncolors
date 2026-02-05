let drawColor = [255, 255, 255]; // white
const colors = [
  { name: 'white', rgb: [255, 255, 255] },
  { name: 'red', rgb: [14, 33, 160] },
  { name: 'blue', rgb: [77, 47, 178] },
  { name: 'green', rgb: [177, 83, 215] },
  { name: 'yellow', rgb: [243, 117, 194] },
  { name: 'purple', rgb: [255, 199, 0] },
  { name: 'lime', rgb: [187, 203, 46] }
];
const colorButtonSize = 50;
const colorButtonPadding = 10;
const centerZoneSize = 200; // Size of the center square with no effects
let snapshots = [];
let activeSounds = []; // Track which sounds are playing
let panningSpeed = {}; // Track panning speed for each sound
let activeQuadrants = []; // Track which quadrants have been entered
let isDrawing = false;
let showOnlyDrawing = false; // Track whether to show only drawing
let drawingBuffer; // Graphics buffer to store drawings separately
let quadrantWidth;
let quadrantHeight;
// Volume slider
let volumeSlider = {
  x: 20,
  y: 40,
  width: 15,
  height: 150,
  value: 0.5, // 0 to 1
  isDragging: false
};
let sounds = {
  'white': null,
  'red': null,
  'blue': null,
  'green': null,
  'yellow': null,
  'purple': null,
  'lime': null
};
// Volume multipliers for each sound
let soundVolumes = {
  'white': 1.0,
  'red': 0.4,    // sound2.wav - quieter
  'blue': 0.4,   // sound3.wav - quieter
  'green': 1.0,
  'yellow': 1.0,
  'purple': 1.0,
  'lime': 1.0
};
let currentSoundColor = null;

// Audio effects for each quadrant
let reverbEffect;
let filterEffect;
let delayEffect;
let osc;

function preload() {
  sounds['white'] = loadSound('assets/sound1.wav');
  sounds['red'] = loadSound('assets/sound2.wav');
  sounds['blue'] = loadSound('assets/sound3.wav');
  sounds['green'] = loadSound('assets/sound4.wav');
  sounds['yellow'] = loadSound('assets/sound5.wav');
  sounds['purple'] = loadSound('assets/sound6.wav');
  sounds['lime'] = loadSound('assets/sound7.wav');
}

function setup() {
  createCanvas(1720, 860);
  drawingBuffer = createGraphics(1720, 860);
  drawingBuffer.clear(); // Start with transparent buffer
  background(35, 35, 35);
  quadrantWidth = width / 2;
  quadrantHeight = height / 2;
  
  // Initialize audio effects
  reverbEffect = new p5.Reverb();
  filterEffect = new p5.Filter();
  delayEffect = new p5.Delay();
  
  // Configure effects
  reverbEffect.set(3, 2);  // decay, delay time
  filterEffect.setType('lowpass'); // Set filter type
  filterEffect.freq(500); // Set initial frequency
  filterEffect.res(25); // Set resonance
  delayEffect.delayTime(0.3);   // delay time only
  delayEffect.feedback(0.1);    // very low feedback
  
  // Create oscillator
  osc = new p5.Oscillator();
  osc.setType('sine');
  osc.amp(0);
  osc.start();
  
  // Enable audio
  userStartAudio();
}

function draw() {
  // Clear and redraw canvas each frame
  background(35, 35, 35);
  
  // Draw zone dividers (only if not in drawing-only mode)
  if (!showOnlyDrawing) {
    drawZones();
  }
  
  // Draw the drawing buffer (always show drawings)
  image(drawingBuffer, 0, 0);
  
  // Draw color buttons (only if not in drawing-only mode)
  if (!showOnlyDrawing) {
    drawColorButtons();
  }
  
  // Draw volume slider (only if not in drawing-only mode)
  if (!showOnlyDrawing) {
    drawVolumeSlider();
  }
  
  // Check if mouse is over volume slider area
  let isOverSlider = mouseX >= volumeSlider.x - 10 && 
                     mouseX <= volumeSlider.x + volumeSlider.width + 10 &&
                     mouseY >= volumeSlider.y - 10 && 
                     mouseY <= volumeSlider.y + volumeSlider.height + 10;
  
  // Draw with mouse
  if (mouseIsPressed && mouseY > colorButtonSize + colorButtonPadding * 2 && !isOverSlider) {
    if (!isDrawing) {
      snapshots.push(drawingBuffer.get()); // Save drawing buffer state before drawing
      isDrawing = true;
      activeQuadrants = []; // Reset quadrants for new drawing
      // Play looping sound for current color
      let colorName = getColorName(drawColor);
      if (colorName !== currentSoundColor) {
        // Start playing new sound (don't stop previous sounds)
        if (sounds[colorName] && !sounds[colorName].isPlaying()) {
          // Restart all currently playing sounds to sync them
          for (let activeSoundColor of activeSounds) {
            if (sounds[activeSoundColor] && sounds[activeSoundColor].isPlaying()) {
              sounds[activeSoundColor].stop();
              sounds[activeSoundColor].loop();
              sounds[activeSoundColor].setVolume(volumeSlider.value * soundVolumes[activeSoundColor]);
            }
          }
          
          // Disconnect all effects before starting new drawing
          sounds[colorName].disconnect();
          sounds[colorName].connect(); // Connect to master output
          sounds[colorName].loop();
          sounds[colorName].setVolume(volumeSlider.value * soundVolumes[colorName]);
          activeSounds.push(colorName); // Track this sound
        }
        currentSoundColor = colorName;
      } else if (sounds[colorName]) {
        // Same color but new drawing - just reset effects, keep sound playing
        if (sounds[colorName].isPlaying()) {
          sounds[colorName].disconnect();
          sounds[colorName].connect(); // Reconnect to master output
        }
      }
    }
    
    // Check if we're in the center zone (no effects)
    let centerX = width / 2;
    let centerY = height / 2;
    let inCenterZone = mouseX > centerX - centerZoneSize / 2 && 
                       mouseX < centerX + centerZoneSize / 2 && 
                       mouseY > centerY - centerZoneSize / 2 && 
                       mouseY < centerY + centerZoneSize / 2;
    
    if (inCenterZone) {
      // In center zone - just ensure original rate, don't disconnect
      if (!activeQuadrants.includes('center')) {
        activeQuadrants.push('center');
        if (sounds[currentSoundColor]) {
          // Just set rate to 1.0, sound is already disconnected from effects above
          sounds[currentSoundColor].rate(1.0);
        }
      }
    } else {
      // Check which quadrant we're in
      let [qx, qy] = getQuadrant(mouseX, mouseY);
      let quadrantKey = qx + '_' + qy;
      
      // If we entered a new quadrant, apply its effect
      if (!activeQuadrants.includes(quadrantKey)) {
        activeQuadrants.push(quadrantKey);
        applyQuadrantEffect(sounds[currentSoundColor], qx, qy);
      }
      
      // Dynamic reverb in top-left quadrant (qx=0, qy=0)
      if (qx === 0 && qy === 0) {
        // Calculate distance along diagonal from center to top-left
        let diagonalProgress = map(mouseX + mouseY, centerX + centerY, 0, 0, 1);
        diagonalProgress = constrain(diagonalProgress, 0, 1);
        
        // Map to reverb amount (more up = more reverb)
        let reverbDecay = map(diagonalProgress, 0, 1, 0.5, 8);
        let reverbDelay = map(diagonalProgress, 0, 1, 0.5, 3);
        reverbEffect.set(reverbDecay, reverbDelay);
      }
      
      // Dynamic filter in top-right quadrant (qx=1, qy=0)
      if (qx === 1 && qy === 0) {
        // Calculate distance along diagonal from center to top-right
        let diagonalProgress = map(mouseX + mouseY, centerX + centerY, width, 0, 1);
        diagonalProgress = constrain(diagonalProgress, 0, 1);
        
        // Change filter type based on diagonal position
        if (diagonalProgress < 0.5) {
          filterEffect.setType('lowpass');
          // Map to lower frequencies for lowpass (more extreme)
          let filterFreq = map(diagonalProgress, 0, 0.5, 100, 1000);
          filterEffect.freq(filterFreq);
        } else {
          filterEffect.setType('highpass');
          // Map to higher frequencies for highpass (more extreme)
          let filterFreq = map(diagonalProgress, 0.5, 1, 1000, 8000);
          filterEffect.freq(filterFreq);
        }
        
        // Increase resonance for more pronounced effect
        filterEffect.res(30);
      }
      
      // Dynamic panning in bottom-left quadrant (qx=0, qy=1)
      if (qx === 0 && qy === 1) {
        // Calculate distance along diagonal from center to bottom-left
        let diagonalProgress = map(mouseX - mouseY, centerX - centerY, -height, 0, 1);
        diagonalProgress = constrain(diagonalProgress, 0, 1);
        
        // Store panning speed for this sound (slower at top-right, faster at bottom-left)
        panningSpeed[currentSoundColor] = map(diagonalProgress, 0, 1, 0.0001, 0.05);
      }
      
      // Dynamic delay in bottom-right quadrant (qx=1, qy=1)
      if (qx === 1 && qy === 1) {
        // Calculate distance along diagonal from center to bottom-right
        let diagonalProgress = map(mouseX + mouseY, centerX + centerY, width + height, 0, 1);
        diagonalProgress = constrain(diagonalProgress, 0, 1);
        
        // Map to delay amount (more bottom-right = more delay)
        let delayTime = map(diagonalProgress, 0, 1, 0.05, 0.5);
        let delayFeedback = map(diagonalProgress, 0, 1, 0.02, 0.5);
        delayEffect.delayTime(delayTime);
        delayEffect.feedback(delayFeedback);
      }
    }
    
    // Draw to the graphics buffer
    drawingBuffer.stroke(drawColor[0], drawColor[1], drawColor[2]);
    drawingBuffer.strokeWeight(5);
    drawingBuffer.line(pmouseX, pmouseY, mouseX, mouseY);
  }
  
  // Apply continuous panning to all active sounds that have panning enabled
  for (let soundColor of activeSounds) {
    if (panningSpeed[soundColor] !== undefined) {
      let speed = panningSpeed[soundColor];
      let panPosition = sin(frameCount * speed);
      sounds[soundColor].pan(panPosition);
    }
  }
}

function getColorName(colorArray) {
  for (let color of colors) {
    if (color.rgb[0] === colorArray[0] && 
        color.rgb[1] === colorArray[1] && 
        color.rgb[2] === colorArray[2]) {
      return color.name;
    }
  }
  return null;
}

function applyQuadrantEffect(sound, qx, qy) {
  // Don't disconnect - layer effects instead
  
  // Apply effect based on quadrant
  if (qx === 0 && qy === 0) {
    // Top-left: Reverb
    sound.connect(reverbEffect);
  } else if (qx === 1 && qy === 0) {
    // Top-right: Filter
    sound.connect(filterEffect);
  } else if (qx === 0 && qy === 1) {
    // Bottom-left: Panner (using built-in pan method)
    // Pan is controlled dynamically in draw loop
  } else if (qx === 1 && qy === 1) {
    // Bottom-right: Delay
    sound.connect(delayEffect);
  }
}

function getQuadrant(x, y) {
  let qx = x < quadrantWidth ? 0 : 1;
  let qy = y < quadrantHeight ? 0 : 1;
  return [qx, qy];
}

function drawZones() {
  push();
  stroke(100, 100, 100, 100);
  strokeWeight(2);
  
  // Draw vertical center line
  line(width / 2, 0, width / 2, height);
  
  // Draw horizontal center line
  line(0, height / 2, width, height / 2);
  
  // Draw diagonal line in top-right quadrant (from center to top-right corner)
  stroke(100, 100, 100, 100);
  strokeWeight(2);
  line(width / 2, height / 2, width, 0);
  
  // Draw diagonal line in top-left quadrant (from center to top-left corner)
  stroke(100, 100, 100, 100);
  strokeWeight(2);
  line(width / 2, height / 2, 0, 0);
  
  // Draw diagonal line in bottom-left quadrant (from center to bottom-left corner)
  stroke(100, 100, 100, 100);
  strokeWeight(2);
  line(width / 2, height / 2, 0, height);
  
  // Draw diagonal line in bottom-right quadrant (from center to bottom-right corner)
  stroke(100, 100, 100, 100);
  strokeWeight(2);
  line(width / 2, height / 2, width, height);
  
  // Draw diagonal labels
  fill(128, 128, 128, 64);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(10);
  // Filter zone labels
  text('c l o s e d', width / 2 + 30, height / 2 - 20);
  text('o p e n', width - 30, 20);
  // Reverb zone labels
  text('l e s s', width / 2 - 30, height / 2 - 20);
  text('m o r e', 30, 20);
  // Panner zone labels
  text('m o n o', width / 2 - 30, height / 2 + 20);
  text('s t e r e o', 30, height - 20);
  // Delay zone labels
  text('l e s s', width / 2 + 30, height / 2 + 20);
  text('m o r e', width - 30, height - 20);
  
  // Draw center zone (no effects)
  stroke(100, 100, 100, 100);
  strokeWeight(2);
  noFill();
  rectMode(CENTER);
  rect(width / 2, height / 2, centerZoneSize, centerZoneSize);
  rectMode(CORNER);
  
  // Draw zone labels
  fill(255, 255, 255, 150);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(14);
  text('REVERB', width / 4, height / 4);
  text('FILTER', 3 * width / 4, height / 4);
  text('PANNER', width / 4, 3 * height / 4);
  text('DELAY', 3 * width / 4, 3 * height / 4);
  text('NO FX', width / 2, height / 2);
  pop();
}

function drawVolumeSlider() {
  push();
  // Background
  fill(30);
  stroke(200);
  strokeWeight(2);
  rect(volumeSlider.x, volumeSlider.y, volumeSlider.width, volumeSlider.height, 5);
  
  // Filled portion (from bottom)
  fill(243, 117, 194);
  noStroke();
  let fillHeight = volumeSlider.height * volumeSlider.value;
  rect(volumeSlider.x, volumeSlider.y + volumeSlider.height - fillHeight, volumeSlider.width, fillHeight, 5);
  
  // Handle
  fill(255);
  let handleY = volumeSlider.y + volumeSlider.height - (volumeSlider.height * volumeSlider.value);
  circle(volumeSlider.x + volumeSlider.width / 2, handleY, 20);
  
  // Label background to prevent stacking
  fill(35, 35, 35);
  noStroke();
  rect(volumeSlider.x + volumeSlider.width + 5, volumeSlider.y, 60, 15);
  
  // Label
  fill(255);
  noStroke();
  textSize(12);
  textAlign(LEFT, TOP);
  text('Vol: ' + Math.round(volumeSlider.value * 100) + '%', volumeSlider.x + volumeSlider.width + 5, volumeSlider.y);
  pop();
}

function drawColorButtons() {
  // Calculate total width of all buttons
  let totalButtons = colors.length + 3; // colors + clear + undo + show drawing only
  let totalWidth = totalButtons * colorButtonSize + (totalButtons - 1) * colorButtonPadding;
  let startX = (width - totalWidth) / 2;
  
  let x = startX;
  for (let color of colors) {
    fill(color.rgb[0], color.rgb[1], color.rgb[2]);
    stroke(200);
    strokeWeight(2);
    rect(x, colorButtonPadding, colorButtonSize, colorButtonSize);
    x += colorButtonSize + colorButtonPadding;
  }
  
  // Clear button
  fill(100);
  stroke(200);
  strokeWeight(2);
  rect(x, colorButtonPadding, colorButtonSize, colorButtonSize);
  fill(255);
  textAlign(CENTER, CENTER);
  textSize(30);
  text('🗑', x + colorButtonSize / 2, colorButtonPadding + colorButtonSize / 2);
  x += colorButtonSize + colorButtonPadding;
  
  // Undo button
  fill(150);
  stroke(200);
  strokeWeight(2);
  rect(x, colorButtonPadding, colorButtonSize, colorButtonSize);
  fill(255);
  textAlign(CENTER, CENTER);
  textSize(40);
  push();
  translate(x + colorButtonSize / 2, colorButtonPadding + colorButtonSize / 2);
  rotate(-0.6); // Rotate left
  text('↺', 0, 0);
  pop();
  x += colorButtonSize + colorButtonPadding;
  
  // Show drawing only button
  fill(showOnlyDrawing ? 80 : 120);
  stroke(200);
  strokeWeight(2);
  rect(x, colorButtonPadding, colorButtonSize, colorButtonSize);
  fill(255);
  textAlign(CENTER, CENTER);
  textSize(30);
  text('🖼', x + colorButtonSize / 2, colorButtonPadding + colorButtonSize / 2);
}

function mousePressed() {
  // Check if clicking on volume slider
  if (mouseX >= volumeSlider.x - 10 && mouseX <= volumeSlider.x + volumeSlider.width + 10 &&
      mouseY >= volumeSlider.y && mouseY <= volumeSlider.y + volumeSlider.height) {
    volumeSlider.isDragging = true;
    volumeSlider.value = constrain(1 - (mouseY - volumeSlider.y) / volumeSlider.height, 0, 1);
    // Apply volume to all active sounds
    for (let soundObj of activeSounds) {
      if (sounds[soundObj]) {
        sounds[soundObj].setVolume(volumeSlider.value * soundVolumes[soundObj]);
      }
    }
    return;
  }
  
  // Calculate total width of all buttons
  let totalButtons = colors.length + 3; // colors + clear + undo + show drawing only
  let totalWidth = totalButtons * colorButtonSize + (totalButtons - 1) * colorButtonPadding;
  let startX = (width - totalWidth) / 2;
  
  // Check if clicking on a color button
  let x = startX;
  for (let color of colors) {
    if (mouseX > x && mouseX < x + colorButtonSize && 
        mouseY > colorButtonPadding && mouseY < colorButtonPadding + colorButtonSize) {
      drawColor = color.rgb;
      return false; // prevent default
    }
    x += colorButtonSize + colorButtonPadding;
  }
  
  // Check if clicking on clear button
  if (mouseX > x && mouseX < x + colorButtonSize && 
      mouseY > colorButtonPadding && mouseY < colorButtonPadding + colorButtonSize) {
    snapshots.push(drawingBuffer.get()); // Save state before clearing
    drawingBuffer.clear(); // Only clear the drawing buffer
    // Stop all sounds
    for (let color in sounds) {
      if (sounds[color] && sounds[color].isPlaying()) {
        sounds[color].stop();
      }
    }
    activeSounds = []; // Clear active sounds tracking
    panningSpeed = {}; // Clear panning speeds
    currentSoundColor = null;
    return false;
  }
  x += colorButtonSize + colorButtonPadding;
  
  // Check if clicking on undo button
  if (mouseX > x && mouseX < x + colorButtonSize && 
      mouseY > colorButtonPadding && mouseY < colorButtonPadding + colorButtonSize) {
    if (snapshots.length > 0) {
      drawingBuffer.clear();
      drawingBuffer.image(snapshots.pop(), 0, 0);
      // Don't affect sounds - undo is only for drawings
    }
    return false;
  }
  x += colorButtonSize + colorButtonPadding;
  
  // Check if clicking on show drawing only button
  if (mouseX > x && mouseX < x + colorButtonSize && 
      mouseY > colorButtonPadding && mouseY < colorButtonPadding + colorButtonSize) {
    showOnlyDrawing = !showOnlyDrawing; // Toggle drawing-only mode
    return false;
  }
}

function mouseReleased() {
  isDrawing = false;
  volumeSlider.isDragging = false;
}

function keyPressed() {
  if (key === 'z' || key === 'Z') {
    if (snapshots.length > 0) {
      drawingBuffer.clear();
      drawingBuffer.image(snapshots.pop(), 0, 0);
      // Don't affect sounds - undo is only for drawings
    }
  }
}

function keyTyped() {
  if (key === 'c' || key === 'C') {
    snapshots.push(drawingBuffer.get()); // Save state before clearing
    drawingBuffer.clear(); // Only clear the drawing buffer, UI will remain
    // Stop all sounds
    for (let color in sounds) {
      if (sounds[color] && sounds[color].isPlaying()) {
        sounds[color].stop();
      }
    }
    activeSounds = []; // Clear active sounds tracking
    panningSpeed = {}; // Clear panning speeds
    currentSoundColor = null;
    return false;
  }
}

function mouseDragged() {
  if (volumeSlider.isDragging) {
    volumeSlider.value = constrain(1 - (mouseY - volumeSlider.y) / volumeSlider.height, 0, 1);
    // Apply volume to all active sounds
    for (let soundObj of activeSounds) {
      if (sounds[soundObj]) {
        sounds[soundObj].setVolume(volumeSlider.value * soundVolumes[soundObj]);
      }
    }
    return false; // Prevent default drag behavior
  }
}
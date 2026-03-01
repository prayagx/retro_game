let storyData = {};
let gameState = {
    inventory: [],
    currentNode: null,
};

// DOM Elements
const dialogueTextEl = document.getElementById("dialogue-text");
const speakerNameEl = document.getElementById("speaker-name");
const speakerPortraitEl = document.getElementById("speaker-portrait");
const choicesContainerEl = document.getElementById("choices-container");
const inventoryListEl = document.getElementById("inventory-list");
const clueCountEl = document.getElementById("clue-count");

// Custom Cursor Logic
const customCursorEl = document.getElementById("custom-cursor");

document.addEventListener('mousemove', (e) => {
    customCursorEl.style.left = e.clientX + 'px';
    customCursorEl.style.top = e.clientY + 'px';
});

document.body.addEventListener('mouseover', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.closest('button') || e.target.tagName === 'A' || e.target.closest('a')) {
        customCursorEl.classList.add('hovering');
    }
});

document.body.addEventListener('mouseout', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.closest('button') || e.target.tagName === 'A' || e.target.closest('a')) {
        customCursorEl.classList.remove('hovering');
    }
});

let typingTimeout = null;
let isTyping = false;
let fullTextToType = "";
let skipTyping = false;

// --- WEB AUDIO API (Synthesized Sounds) ---
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
    }
}

function playBeep(freq = 400, type = 'square', duration = 0.05, vol = 0.05) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gainNode.gain.setValueAtTime(vol, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function playTypingSound() { playBeep(Math.random() * 200 + 600, 'square', 0.03, 0.02); }
function playHoverSound() { playBeep(300, 'sawtooth', 0.1, 0.03); }
function playSelectSound() { playBeep(800, 'square', 0.1, 0.05); }
function playItemGet() { 
    playBeep(400, 'sine', 0.1, 0.05); 
    setTimeout(() => playBeep(600, 'sine', 0.1, 0.05), 100);
    setTimeout(() => playBeep(1200, 'sine', 0.2, 0.05), 200);
}
function playGlitch() {
    for(let i=0; i<3; i++) {
        setTimeout(() => playBeep(Math.random()*1000 + 200, 'sawtooth', 0.05, 0.03), i*40);
    }
}

// Procedural Ambient Drone (Cyberpunk Mood)
let ambientNodes = [];
let isBgmPlaying = true;

function startAmbientDrone() {
    if (!audioCtx) return;
    if (ambientNodes.length > 0) return; // Already playing

    const baseFreq = 55; // Low A
    
    // Create 3 offset oscillators for a thick drone
    for(let i=0; i<3; i++) {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        const lfo = audioCtx.createOscillator(); // Low Frequency Oscillator for movement
        const lfoGain = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();

        osc.type = i === 1 ? 'sawtooth' : 'sine';
        osc.frequency.value = baseFreq * (1 + (i * 0.01)); // Slight detune

        // Filter setup
        filter.type = 'lowpass';
        filter.frequency.value = 400 + (i * 100);

        // LFO setup (slowly modulates volume)
        lfo.type = 'sine';
        lfo.frequency.value = 0.05 + (i * 0.02); // Very slow
        
        lfoGain.gain.value = 0.05; // Depth of modulation
        lfo.connect(lfoGain);

        // Connect LFO to main Gain
        gainNode.gain.value = 0.05; // Base volume (low)
        lfoGain.connect(gainNode.gain); 

        // Routing
        osc.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        osc.start();
        lfo.start();

        ambientNodes.push({ osc, lfo, gainNode, lfoGain, filter });
    }
}

function stopAmbientDrone() {
    ambientNodes.forEach(nodes => {
        nodes.gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 1); // Fade out
        setTimeout(() => {
            nodes.osc.stop();
            nodes.lfo.stop();
        }, 1500);
    });
    ambientNodes = [];
}
// ----------------------------------------

async function initGame() {
    try {
        const response = await fetch("data/story_brain.json");
        storyData = await response.json();
        
        // Setup initial listener to unlock audio context on first click
        const startBtn = document.getElementById('start-btn');
        startBtn.addEventListener('click', () => {
            initAudio();
            playSelectSound();
            if(isBgmPlaying) startAmbientDrone(); // Start bg music
            document.getElementById('start-screen').style.display = 'none';
            document.getElementById('game-dashboard').style.display = 'grid';
            startGame();
        }, { once: true });

        // Setup BGM Toggle Listener
        const bgmToggle = document.getElementById('bgm-toggle');
        if(bgmToggle) {
            bgmToggle.addEventListener('click', () => {
                isBgmPlaying = !isBgmPlaying;
                if(isBgmPlaying) {
                    bgmToggle.innerText = "BGM: ON [X]";
                    if(document.getElementById('game-dashboard').style.display !== 'none') {
                        startAmbientDrone();
                    }
                } else {
                    bgmToggle.innerText = "BGM: OFF [ ]";
                    stopAmbientDrone();
                }
            });
        }

    } catch (error) {
        console.error("Error loading story data:", error);
        dialogueTextEl.innerHTML = "<span style='color:red'>CRITICAL ERROR: Failed to load story_brain.json</span>";
    }
}

function startGame() {
    gameState.currentNode = storyData.start_node;
    gameState.inventory = [];
    renderNode(gameState.currentNode);
}

function showToast(message) {
    playItemGet();
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerText = `[ DATA ACQUIRED: ${message} ]`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 500);
    }, 3000);
}

function renderNode(nodeId) {
    const node = storyData.nodes[nodeId];
    if (!node) return;

    gameState.currentNode = nodeId;
    choicesContainerEl.innerHTML = "";

    // Handle Rewards
    if (node.rewards) {
        let addedNew = false;
        node.rewards.forEach(reward => {
            if (!gameState.inventory.find(i => i.id === reward.id)) {
                gameState.inventory.push(reward);
                addedNew = true;
                showToast(reward.name);
            }
        });
        if (addedNew) updateInventoryUI();
    }

    // UI Updates - Speaker Name
    const speakerId = node.speaker || "System";
    let speakerName = speakerId;
    let speakerColor = "var(--text-color)";

    if (storyData.characters && storyData.characters[speakerId]) {
        speakerName = storyData.characters[speakerId].name;
        
        // Color code speaker names
        if (speakerId === "Jax") speakerColor = "var(--accent-blue)";
        if (speakerId === "Vane") speakerColor = "var(--accent-orange)";
        if (speakerId === "Kira") speakerColor = "var(--accent-purple)";
        
        // Handle Portrait Glitch
        speakerPortraitEl.src = storyData.characters[speakerId].portrait;
        speakerPortraitEl.style.display = "block";
    } else {
        speakerPortraitEl.src = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="; // Blank out
        speakerColor = "var(--text-color)";
    }

    speakerNameEl.innerText = speakerName;
    speakerNameEl.style.color = speakerColor;

    // Glitch effect on character change
    speakerNameEl.classList.add("glitch-anim");
    speakerPortraitEl.classList.add("glitch-anim");
    playGlitch();
    setTimeout(() => {
        speakerNameEl.classList.remove("glitch-anim");
        speakerPortraitEl.classList.remove("glitch-anim");
    }, 300);

    // Typewriter
    fullTextToType = syntaxHighlightText(node.text);
    skipTyping = false;
    typeWriter(fullTextToType, () => {
        renderChoices(node.choices);
    });
}

// Function to add color spans around specific names/keywords
function syntaxHighlightText(text) {
    let result = text;
    // Highlight characters
    result = result.replace(/\b(Vane)\b/g, '<span class="name-vane">$1</span>');
    result = result.replace(/\b(Kira)\b/g, '<span class="name-kira">$1</span>');
    result = result.replace(/\b(Jax)\b/g, '<span class="name-jax">$1</span>');
    result = result.replace(/\b(Zero)\b/g, '<span class="name-zero">$1</span>');
    // Highlight clues based on inventory or just basic formatting
    result = result.replace(/\[(.*?)\]/g, '<span class="clue-text">[$1]</span>');
    result = result.replace(/\*(.*?)\*/g, '<span class="clue-text">$1</span>');
    return result;
}

function renderChoices(choices) {
    if (!choices || choices.length === 0) return;

    choices.forEach(choice => {
        if (choice.required_clues) {
            const hasAllClues = choice.required_clues.every(req => 
                gameState.inventory.some(item => item.id === req)
            );
            if (!hasAllClues) return;
        }

        const btn = document.createElement("button");
        btn.classList.add("choice-btn");
        
        // Provide syntax highlighting to buttons too
        let btnText = choice.text;
        btnText = btnText.replace(/\[(.*?)\]/g, '<span class="clue-text">[$1]</span>');

        btn.innerHTML = `> ${btnText}`;
        
        btn.onmouseenter = () => { if(!isTyping) playHoverSound(); };

        btn.onclick = (e) => {
            e.stopPropagation(); // Prevent trigger body skip
            if (isTyping) return;
            playSelectSound();
            renderNode(choice.next_node);
        };
        choicesContainerEl.appendChild(btn);
    });
}

function updateInventoryUI() {
    clueCountEl.innerText = gameState.inventory.length;
    inventoryListEl.innerHTML = "";
    
    if (gameState.inventory.length === 0) {
        inventoryListEl.innerHTML = "<li class='empty-inv'>No data blocks recovered.</li>";
    } else {
        gameState.inventory.forEach(item => {
            const li = document.createElement("li");
            li.innerText = item.name;
            inventoryListEl.appendChild(li);
        });
    }
}

function typeWriter(htmlText, callback) {
    if (typingTimeout) clearTimeout(typingTimeout);
    isTyping = true;
    dialogueTextEl.innerHTML = "";
    
    // To handle HTML tags during typewriting, we parse text differently.
    // For simplicity, we create a temp div, get pure text, and type it out while maintaining DOM structure.
    // However, a simpler approach for mixed HTML typing is chunking or just skipping HTML tags.
    
    let isTag = false;
    let i = 0;
    
    function type() {
        if (skipTyping) {
            dialogueTextEl.innerHTML = htmlText + '<span class="type-cursor"></span>';
            isTyping = false;
            if (callback) callback();
            return;
        }

        if (i < htmlText.length) {
            let char = htmlText.charAt(i);
            
            if (char === '<') isTag = true;
            if (char === '>') { isTag = false; i++; type(); return; }

            if (!isTag && (i % 2 === 0)) playTypingSound(); // Play sound every other character to avoid audio clipping

            dialogueTextEl.innerHTML = htmlText.substring(0, i + 1) + '<span class="type-cursor"></span>';
            i++;
            
            // if we are parsing inside an HTML tag, rush through it instantly
            if(isTag) {
                type();
            } else {
                typingTimeout = setTimeout(type, 20); // Typing speed
            }
            
        } else {
            dialogueTextEl.innerHTML = htmlText + '<span class="type-cursor"></span>'; 
            isTyping = false;
            if (callback) callback();
        }
    }
    type();
}

document.body.addEventListener('click', () => {
    if (isTyping) skipTyping = true;
});

function toggleAboutModal() {
    playSelectSound();
    const modal = document.getElementById('about-modal');
    modal.style.display = modal.style.display === 'none' ? 'flex' : 'none';
}

initGame();

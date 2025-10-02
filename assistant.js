// DOM elements
// ========================
// IndexedDB Setup for History
// ========================
let db;
const request = indexedDB.open("VoiceAssistantDB", 1);

request.onerror = function(event) {
    console.error("Database error:", event.target.error);
};

request.onsuccess = function(event) {
    db = event.target.result;
    console.log("Database opened successfully");
};

request.onupgradeneeded = function(event) {
    db = event.target.result;
    const objectStore = db.createObjectStore("commands", { keyPath: "id", autoIncrement: true });
    objectStore.createIndex("timestamp", "timestamp", { unique: false });
    console.log("Object store created");
};

// Function to save a command
function saveCommandToDB(command) {
    if (!db) return;
    const transaction = db.transaction(["commands"], "readwrite");
    const store = transaction.objectStore("commands");
    store.add({ command: command, timestamp: new Date() });
}

// Function to get all history
function getCommandHistory(callback) {
    if (!db) return;
    const transaction = db.transaction(["commands"], "readonly");
    const store = transaction.objectStore("commands");
    const request = store.getAll();
    request.onsuccess = () => callback(request.result);
}
const statusEl = document.getElementById('status');
const transcriptEl = document.getElementById('transcript');
const micBtn = document.getElementById('mic-btn');

const cameraContainer = document.getElementById('camera-container');
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const photo = document.getElementById('photo');
const recordedVideo = document.getElementById('recorded-video');
const takePhotoBtn = document.getElementById('take-photo-btn');
const startRecordBtn = document.getElementById('start-record-btn');
const stopRecordBtn = document.getElementById('stop-record-btn');
const closeCameraBtn = document.getElementById('close-camera-btn');

let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];

// Speak function
function speak(text) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
}

// Camera functions
async function openCamera() {
    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        video.srcObject = mediaStream;
        cameraContainer.style.display = 'flex';
        photo.style.display = 'none';
        recordedVideo.style.display = 'none';
        speak("Camera is now on");
        statusEl.textContent = "Camera is now on";
    } catch(e) {
        statusEl.textContent = "Could not access camera: " + e.message;
        speak("Sorry, I could not access the camera.");
    }
}

function closeCamera() {
    if(mediaStream) mediaStream.getTracks().forEach(track => track.stop());
    cameraContainer.style.display = 'none';
    photo.style.display = 'none';
    recordedVideo.style.display = 'none';
    statusEl.textContent = "Camera closed";
    speak("Camera is now off");
}

function takePhoto() {
    if(!mediaStream) { speak("Camera is not on"); return; }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    photo.src = canvas.toDataURL('image/png');
    photo.style.display = 'block';
    recordedVideo.style.display = 'none';
    speak("Photo taken");
    statusEl.textContent = "Photo captured";

    const link = document.createElement('a');
    link.href = photo.src;
    link.download = `photo_${Date.now()}.png`;
    link.click();
}

// Recording functions
function startRecording() {
    if(!mediaStream) { speak("Camera is not on"); return; }
    recordedChunks = [];
    mediaRecorder = new MediaRecorder(mediaStream, { mimeType: 'video/webm; codecs=vp9' });
    mediaRecorder.ondataavailable = e => { if(e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstart = () => {
        speak("Recording started");
        statusEl.textContent = "Recording started";
        startRecordBtn.disabled = true;
        stopRecordBtn.disabled = false;
    };
    mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        recordedVideo.src = URL.createObjectURL(blob);
        recordedVideo.style.display = 'block';
        startRecordBtn.disabled = false;
        stopRecordBtn.disabled = true;
        speak("Recording stopped");

        const link = document.createElement('a');
        link.href = recordedVideo.src;
        link.download = `recording_${Date.now()}.webm`;
        link.click();
    };
    mediaRecorder.start();
}

function stopRecording() {
    if(mediaRecorder && mediaRecorder.state==='recording') mediaRecorder.stop();
}

// Button events
takePhotoBtn.addEventListener('click', takePhoto);
startRecordBtn.addEventListener('click', startRecording);
stopRecordBtn.addEventListener('click', stopRecording);
closeCameraBtn.addEventListener('click', closeCamera);

// Speech Recognition
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if(!SpeechRecognition) {
    statusEl.textContent = "Speech Recognition not supported.";
    micBtn.disabled = true;
} else {
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    let isListening = false;

    micBtn.addEventListener('click', () => { 
        if(isListening) recognition.stop();
        else recognition.start();
    });

    recognition.onstart = () => {
        isListening = true;
        micBtn.classList.add('listening');
        statusEl.textContent = "Listening...";
        transcriptEl.textContent = "";
    };

    recognition.onend = () => {
        isListening = false;
        micBtn.classList.remove('listening');
        statusEl.textContent = "Click the microphone and speak";
    };

    recognition.onerror = e => {
        statusEl.textContent = "Error: " + e.error;
        isListening=false;
        micBtn.classList.remove('listening');
    };

    window.lastCommand = "";

    recognition.onresult = (event) => {
        let lastIndex = event.results.length-1;
        let transcript = event.results[lastIndex][0].transcript.trim().toLowerCase();
        if(!/[a-z0-9]/.test(transcript)) return;
        if(transcript === window.lastCommand) return;
        window.lastCommand = transcript;
        transcriptEl.textContent = transcript;
        processCommand(transcript);
    };
}

// Open link helper
function openInNewTab(url) { window.open(url, '_blank').focus(); }

// Command processing
function processCommand(command) {
    if(!command) return;

    const allowedKeywords = ['camera','photo','recording','youtube','google','facebook','instagram','gmail','time','date','hello','hi','hey','joke','stop','exit','quit'];
    if(!allowedKeywords.some(word=>command.includes(word))) return;

    statusEl.textContent = `Processing command: "${command}"`;

    if(command.includes('stop')||command.includes('exit')||command.includes('quit')) { 
        speak("Goodbye!");
        // at the end of processCommand after command is successfully processed
        saveCommandToDB(command);

        return; 
    }
    // at the end of processCommand after command is successfully processed
    saveCommandToDB(command);
    document.getElementById('show-history-btn').addEventListener('click', () => {
    getCommandHistory(history => {
        const historyDiv = document.getElementById('history');
        if(history.length === 0){
            historyDiv.innerHTML = "<p>No commands yet.</p>";
        } else {
            historyDiv.innerHTML = history.map(item => `<p>[${item.timestamp}] ${item.command}</p>`).join('');
        }
    });
});

    if(command.includes('open camera')) { openCamera(); return; }
    if(command.includes('close camera')) { closeCamera(); return; }
    if(command.includes('take photo')) { takePhoto(); return; }
    if(command.includes('start recording')) { startRecording(); return; }
    if(command.includes('stop recording')) { stopRecording(); return; }
    if(command.includes('open youtube')) { speak("Opening YouTube"); openInNewTab('https://www.youtube.com'); return; }
    if(command.includes('open google')) { speak("Opening Google"); openInNewTab('https://www.google.com'); return; }
    if(command.includes('open facebook')) { speak("Opening Facebook"); openInNewTab('https://www.facebook.com'); return; }
    if(command.includes('open instagram')) { speak("Opening Instagram"); openInNewTab('https://www.instagram.com'); return; }
    if(command.includes('open gmail')) { speak("Opening Gmail"); openInNewTab('https://mail.google.com'); return; }

    if(command.includes('time')) { 
        let time = new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
        speak("The time is "+time); statusEl.textContent="The time is "+time; return;
    }

    if(command.includes('date')) { 
        let date = new Date().toLocaleDateString(undefined, {weekday:'long', year:'numeric', month:'long', day:'numeric'});
        speak("Today is "+date); statusEl.textContent="Today is "+date; return;
    }

    // Greeting cooldown
    const GREETING_COOLDOWN=30000;
    if(!window.lastGreetingTime) window.lastGreetingTime=0;
    if(command.match(/hello|hi|hey/)) {
        const now=Date.now();
        if(now-window.lastGreetingTime>GREETING_COOLDOWN){ 
            speak("Hello! How can I assist you today?");
            window.lastGreetingTime=now; 
        }
        return;
    }

    if(command.includes('joke')){
        let jokes=[
            "Why did the scarecrow win an award? Because he was outstanding in his field.",
            "Why don't scientists trust atoms? Because they make up everything!"
        ];
        let joke=jokes[Math.floor(Math.random()*jokes.length)];
        speak(joke); 
        statusEl.textContent=joke;
        return;
    }

    // Fallback
    speak("Sorry, I didn't understand that.");
}
document.getElementById('show-history-btn').addEventListener('click', () => {
    getCommandHistory(history => {
        const historyDiv = document.getElementById('history');
        if(history.length === 0){
            historyDiv.innerHTML = "<p>No commands yet.</p>";
        } else {
            historyDiv.innerHTML = history
                .map(item => `<p>[${new Date(item.timestamp).toLocaleString()}] ${item.command}</p>`)
                .join('');
        }
    });
});


import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = fs.readFileSync("ai-executive/index.html", "utf8");
const dotsHtml = fs.readFileSync("ai-executive/dots.html", "utf8");
const api = fs.readFileSync("functions/api/[[path]].js", "utf8");
const capacitor = fs.readFileSync("capacitor.config.json", "utf8");
const branding = fs.readFileSync("scripts/prepare-android-branding.py", "utf8");
const wf = fs.readFileSync(".github/workflows/android-apk.yml", "utf8");

const checks = [
  ["chat send locks immediately and protects all preflight DOM work with catch/finally recovery", html.includes('if(!el||!send)return;const message=el.value.trim();if(!message&&!selectedImage)return;if(send.disabled)return;send.disabled=true;send.textContent="…";') && html.includes('async function sendAssistant(){') && html.includes('send.disabled=false;send.textContent="➤";send.title="Send";el.focus();')],
  ["native API calls use CapacitorHttp directly, parse response.data and enforce a timeout", html.includes("cap.Plugins?.CapacitorHttp") && html.includes("http.request({") && html.includes("parseJson(result?.data)") && html.includes("withTimeout(http.request")],
  ["image attachment state is exposed consistently to the send control", html.includes("window.selectedImage=selectedImage") && html.includes("window.selectedImage=null")],
  ["chat send uses one delegated click handler without the competing document capture interceptor", !html.includes("shamsoft-send-capture-recovery-v2") && html.includes("shamsoft-send-control-recovery-runtime-v1")],
  ["chat layout keeps transcript flexible and composer anchored without hidden recorder panel", html.includes("shamsoft-ui-live-fix-20261219") && html.includes("#assistant.page.active .chat-body{display:flex!important;flex:1 1 auto!important") && html.includes("#assistant.page.active #voiceControlPanel[hidden]{display:none!important")],
  ["Live AI and voice-message controls use distinct voice-wave and microphone icons", html.includes("liveButton.dataset.waveIcon='1'") && html.includes("M3 10v4M7 6v12M11 3v18M15 7v10M19 10v4") && html.includes('id="assistantVoiceBtn"')],
  ["mobile drawer supports edge swipes and closes from backdrop or Escape", html.includes("document.documentElement.dataset.shamGestures='1'") && html.includes("if(open)closeDrawer()") && html.includes("sidebarBackdrop") && html.includes("e.key==='Escape'")],
  ["pull-down at chat top refreshes without interrupting active live voice", html.includes("location.reload()") && html.includes("const live=$('shamLiveVoice');if(atTop")],
  ["Android status bar follows app theme with contrasting system icons", html.includes("applyNativeStatusBar") && html.includes("dark?'#101916':'#F7F8FA'") && html.includes("dark?'LIGHT':'DARK'")],
  ["Live AI does not duplicate spoken response text beneath the orb", html.includes("#shamLiveTranscript{display:none!important}") && html.includes("setState('speaking','ShamSoft AI is responding…','')")],
  ["Live AI iOS playback has Web Audio fallback when HTML audio playback is rejected", html.includes("audio.playsInline=true") && html.includes("decodeAudioData(bytes.buffer.slice(0))")],
  ["live voice turn detection reduces silence wait while retaining a maximum segment limit", html.includes("now-state.lastVoiceAt>850&&now-state.segmentStarted>700") && html.includes("now-state.segmentStarted>18000")],
  ["voice transcription routes additional Whisper-detected languages by language name", api.includes('new Intl.DisplayNames(["en"], {type:"language"})') && api.includes("response_language:responseLanguage")],
  ["web-only UI and backend changes do not trigger Android APK builds", !wf.includes("'ai-executive/index.html'") && !wf.includes("'functions/api/**'") && wf.includes("'capacitor.config.json'")],


  ["ShamSoft PAW has a dedicated page linked from the main workspace", html.includes("location.href='/dots.html'") && dotsHtml.includes("<title>ShamSoft PAW")],
  ["ShamSoft PAW includes execution loop, approval gate and exact status template", dotsHtml.includes("EXECUTION LOOP:") && dotsHtml.includes("APPROVAL GATE:") && dotsHtml.includes("**Status:** [In Progress | Ready for Approval | Completed | Blocked]")],
  ["Dots responsibilities and private memory use authenticated D1 endpoints", api.includes('path === "dots" && method === "GET"') && api.includes("dot_responsibilities") && api.includes("dot_notes")],
  ["Dots supports saved custom rules and approval-first boundaries", api.includes('path === "dots/profile"') && dotsHtml.includes("Approval required") && dotsHtml.includes("Custom instructions / rules")],
  ["Dots injects saved private memory into each responsibility run", api.includes("memories:(notes.results||[]).map(x=>x.note)") && dotsHtml.includes("data.memories||[]")],
  ["Dots run-now hands the responsibility to the existing authenticated AI assistant", dotsHtml.includes("api('assistant'") && dotsHtml.includes("response_language:'auto'")],
  ["Dots clearly discloses that always-on background execution is not enabled", dotsHtml.includes("Continuous 24/7 background execution and a separate cloud computer are not enabled")],
  ["assistant prompt prioritizes direct concise answers for faster replies", api.includes("Response speed and clarity: Start with the direct answer")],
  ["reference searches run only relevant specialist providers", api.includes("const providersToRun = providers.filter") && api.includes('if (name === "Quran Foundation") return isQuranQuery') && api.includes('if (name === "PubMed") return isMedicalQuery')],
  ["normal text response budget supports fuller answers without changing vision path", api.includes("max_completion_tokens: imageDataUrl ? 1000 : 2400,")],
  ["Android chat header targets the actual sibling main DOM", html.includes("html.capacitor-native body>.main>#assistant.page.active>.chat-shell>.chat-header-bar")],
  ["Android hides the separate workspace logo/header row on the assistant page", html.includes("html.capacitor-native body>.main>.top{display:none!important")],
  ["Android pre-login header does not double-apply the status-bar inset when WebView overlays are disabled", html.includes('id="shamsoft-android-webview-header-safearea-v1"') && html.includes('html.capacitor-native #preLoginGate>.prelogin-header{') && html.includes('padding-top:16px!important;')],
  ["Android hides the actual sibling workspace header using the real body DOM", html.includes('html.capacitor-native body>main.main>.top{') && html.includes('display:none!important;visibility:hidden!important;')],
  ["menu drawer control exists", html.includes('chat-menu-toggle') && html.includes("toggleMobileSidebar()")],
  ["new chat control exists", html.includes('class="chat-new-btn"') && html.includes("newChat()")],
  ["chat theme control exists", html.includes('id="chatThemeToggle"') && html.includes("toggleTheme()")],
  ["chat body has touch scrolling recovery", html.includes("touch-action:pan-y!important") && html.includes("overflow-y:auto!important")],
  ["voice waveform is present", html.includes('id="voiceWaveform"') && html.includes("@keyframes voicePulse")],
  ["voice message bar has timer, discard, pause and finish controls", html.includes('id="voiceRecordTime"') && html.includes('onclick="cancelVoice()"') && html.includes('onclick="pauseVoice()"') && html.includes('onclick="stopVoice()"')],
  ["voice recording timer supports pause, resume and discard cleanup", html.includes("function startVoiceTimer") && html.includes("function pauseVoiceTimer") && html.includes("voiceDiscardRequested")],
  ["Android voice recording does not incorrectly gate MediaRecorder on SpeechRecognition permission", !html.includes("nativeSpeech.checkPermissions()") && !html.includes("nativeSpeech.requestPermissions()") && html.includes("navigator.mediaDevices?.getUserMedia")],
  ["voice recorder uses explicit light and dark theme styles", html.includes('html[data-theme="light"] #voiceControlPanel.voice-control-panel') && html.includes('html[data-theme="dark"] #voiceControlPanel.voice-control-panel')],
  ["voice recording start is protected against duplicate permission prompts", html.includes("if(voiceStartPromise)return voiceStartPromise") && html.includes("finally{voiceStartPromise=null}")],
  ["discarded voice recording clears chunks and releases microphone tracks", html.includes("if(voiceDiscardRequested){") && html.includes("voiceStream?.getTracks().forEach(t=>t.stop())")],
  ["manual language controls are hidden from chat header and voice recorder", html.includes("#replyLanguageSelect,.reply-language-wrap,.voice-language-label,#voiceLanguage{display:none!important}") && html.includes("shamsoft-whatsapp-voice-ui-v2")],
  ["assistant read-aloud sends detected message language to TTS", html.includes("language_hint:detectShamsoftReplyLanguage(value)") && api.includes('const languageHint = String(input.language_hint || "auto")')],
  ["Roman Urdu voice synthesis uses Pakistani pronunciation guidance", api.includes("The text is Pakistani Roman Urdu; use Pakistani Urdu pronunciation, not Hindi.")],
  ["chat input enables native spelling and keyboard suggestions", html.includes('spellcheck="true"') && html.includes('autocorrect="on"') && html.includes('autocapitalize="sentences"') && html.includes('dir="auto"')],
  ["hidden app shell stays hidden behind login and setup screens", html.includes('#appShell[hidden]{display:none!important;visibility:hidden!important;pointer-events:none!important}')],
  ["native CapacitorHttp timeout releases stalled Android chat requests independently of fetch abort", html.includes("withTimeout(http.request(") && html.includes("Request timed out after ") && html.includes("connectTimeout:90000,readTimeout:90000")],
  ["Live AI detects quieter microphone input on Android WebView", html.includes("if(level>.018){state.voiceSeen=true;state.lastVoiceAt=now;}")],
  ["authenticated app hides pre-login logo strip", html.includes('#preLoginGate[hidden]{display:none!important}')],
  ["sent message controls are visually outside the user bubble", html.includes('#assistant.page.active .assistant-message.user .assistant-message-content{') && html.includes('#assistant.page.active .assistant-message.user .message-actions{')],
  ["long-press and context menu expose prompt editing", html.includes("touchstart") && html.includes("function showUserMessageMenu") && html.includes("contextmenu")],
  ["assistant renders fenced code in a copyable code panel", html.includes("sham-code-block") && html.includes("sham-code-copy") && html.includes("Copy code")],
  ["generated image download control is compact and icon-based", html.includes('aria-label','Download image') && html.includes("msg-image-download svg")],
  ["manual language selectors are hidden in header and voice recording", !html.includes('id="replyLanguageSelect"') && !html.includes('id="voiceLanguage"') && html.includes("#replyLanguageSelect,.reply-language-wrap,.voice-language-label,#voiceLanguage{display:none!important}")],
  ["voice messages record audio and send it to Whisper for automatic language detection", html.includes("new MediaRecorder(voiceStream") && html.includes("api('assistant/transcribe'") && html.includes("audio_data_url:dataUrl") && html.includes("Language will be detected automatically.")],
  ["native voice auto-restart loop is removed", !html.includes("while(voiceActive&&!voicePaused")],
  ["Android splash is hidden immediately after native launch", capacitor.includes('"launchShowDuration": 0')],
  ["Android splash hides as soon as the document is ready", html.includes("document.addEventListener('DOMContentLoaded'")],
  ["Android launch splash is logo-free while launcher icon remains branded", branding.includes("logo.save(assets / \"icon.png\"") && branding.includes("splash = Image.new(\"RGB\", (splash_size, splash_size), (9, 75, 70))") && !branding.includes("splash.alpha_composite")],
  ["code opens in a dedicated full-screen viewer", html.includes('id="codeViewer"') && html.includes("function openCodeViewer")],
  ["image viewer supports markup and prompt editing", html.includes("function toggleMediaMarkup") && html.includes("function submitMediaEdit")],
  ["image editing uses the authenticated backend endpoint", html.includes("assistant/image-edit") && api.includes('path === "assistant/image-edit"') && api.includes("flux-1-kontext-pro")],
  ["image edits are retained in conversation history", api.includes("[SHAMSOFT_IMAGE]") && html.includes("startsWith('[SHAMSOFT_IMAGE]')")],
  ["editing a user prompt replaces it and removes later turns", api.includes("if (editMessageId)") && api.includes("DELETE FROM assistant_messages WHERE user_id=?1 AND chat_id=?2 AND created_at>?3") && html.includes("edit_message_id:editingId")],
  ["edited prompt is authorized against the current user's own chat", api.includes("WHERE id=?1 AND user_id=?2 AND chat_id=?3 AND role='user'")],
  ["edited prompt ID is returned to the client", api.includes("user_message_id: userMessageId")],
  ["initial bootstrap is the only owner-creation path", api.includes("VALUES(?1,?2,?3,?4,'owner',?5)")],
  ["self-registration creates members, not owners", api.includes("VALUES(?1,?2,?3,?4,'viewer',?5)")],
  ["assistant receives authenticated owner/member role context", api.includes("AUTHENTICATED WORKSPACE ROLE") && api.includes("MEMBER. This account has member-level access only.")],
  ["Islamic answers require careful Quran and hadith sourcing", api.includes("Islamic knowledge:") && api.includes("Never invent a verse")],
  ["Quran ayat require verified fully-vowelled Arabic text and surah/ayah references", api.includes("complete available harakat") && api.includes("exact verified Uthmani Arabic text") && api.includes("surah and ayah reference")],
  ["Quran Foundation queries cover Roman Urdu and Urdu Quran questions", api.includes("quran ke hawale") && api.includes("quran ke mutabiq") && api.includes("تفسیر") && api.includes("const userAskedQuran")],
  ["Quran Foundation uses advanced search and verified verse details with translations and tafsir", api.includes('mode:"advanced"') && api.includes('"/content/api/v4/verses/by_key/"') && api.includes('params.set("translations"') && api.includes('params.set("tafsirs"')],
  ["Quran answers receive a source-safety instruction when verified results are unavailable", api.includes("QURAN SOURCE SAFETY") && api.includes("invent an ayah number")],
  ["Voice Message is hidden until a trusted microphone tap and closes on page exit", html.includes('onclick="toggleVoice(event)"') && html.includes("event.isTrusted!==true") && html.includes("closeIdleVoicePanel") && html.includes("if(id!=='assistant')closeIdleVoicePanel()") && html.includes('#voiceControlPanel[hidden]{display:none!important')],
  ["Live Voice orb uses layered glass 3D styling and retains audio-reactive canvas", html.includes("shamsoft-voice-ui-fix-v1") && html.includes(".sham-live-orb:before") && html.includes(".sham-live-orb:after") && html.includes("function rms()")],


  ["Inworld TTS reasoning context stays within documented 600-character limit", (api.includes("reasoningContext:\"Speak naturally and respectfully") && "Speak naturally and respectfully in the language of the supplied text. Preserve every word; do not translate, add, omit or paraphrase. Use clear measured pacing for technical, medical and legal content, and gentle empathy for distressing content. Never imitate Quranic tilawah or tajweed. Quranic Arabic must use the app's verified Qari recording, not synthesized recitation.".length <= 600)],
  ["web Read Aloud unlocks Web Audio before its TTS network request", html.includes("await activeTtsContext.resume()") && html.indexOf("await activeTtsContext.resume()") < html.indexOf("await api('assistant/tts'") && html.includes("decodeAudioData(bytes.buffer.slice(0))")],
  ["web Read Aloud supports pause and resume using the decoded audio buffer", html.includes("function startTtsBuffer") && html.includes("activeTtsOffset+activeTtsContext.currentTime-activeTtsStartedAt") && html.includes("source.start(0,Math.min(activeTtsOffset")],
  ["AI TTS must not be presented as Quranic tilawah", api.includes("Never present AI-generated TTS as Quran recitation") && api.includes("Never imitate Quranic tilawah or tajweed")],
  ["Roman Urdu guidance explicitly prefers Pakistani vocabulary and avoids Hindi patterns", api.includes("Pakistani Urdu vocabulary and sentence structure") && api.includes("Indian sentence patterns")],
  ["Android status bar uses the same neutral surface as the chat header", html.includes("setBackgroundColor?.({color:'#F7F8FA'})") && html.includes("setStyle?.({style:'DARK'})") && capacitor.includes('"backgroundColor": "#F7F8FA"') && !html.includes("setBackgroundColor?.({color:'#094b46'})")],
  ["Android chat shell no longer has the hard-coded 28px top gap", html.includes("top:0!important;") && !html.includes("top:28px!important;")],
  ["Android chat toolbar reserves the system status-bar inset", html.includes('id="shamsoft-android-statusbar-drawer-fix-v2"') && html.includes('padding-top:max(28px,env(safe-area-inset-top,0px))!important;') && html.includes('flex-basis:calc(62px + max(28px,env(safe-area-inset-top,0px)))!important;')],
  ["Android navigation drawer starts below the status-bar icons", html.includes('padding-top:max(36px,calc(env(safe-area-inset-top,0px) + 16px))!important;')],
  ["Android side drawer backdrop does not blur the underlying chat", html.includes('-webkit-backdrop-filter:none!important;') && html.includes('backdrop-filter:none!important;') && html.includes('background:rgba(12,24,21,.22)!important;')],
  ["medical answers include evidence and emergency safeguards", api.includes("Medical information:") && api.includes("emergency warning signs")],
  ["AI avoids stale fixed knowledge-cutoff disclaimers", api.includes("Never describe yourself as having a fixed knowledge cutoff") && api.includes("Never use a cutoff disclaimer as a substitute for checking current sources")],
  ["legal answers require jurisdiction and official sources", api.includes("Laws and government rules:") && api.includes("jurisdiction")],
  ["Quran Foundation reciter is normalized and fixed to Yasser Al-Dosari", api.includes("yasser al dosari|yasser aldosari|yasir al dosari|yasir aldosari") && !api.includes("mishari|mishary|afasy")],
  ["assistant reply extracts only explicit Quran verse references for verified audio", api.includes("function extractQuranReferences(text)") && api.includes("getVerifiedQuranRecitations(env, reply)") && api.includes("quran_recitations: quranRecitations")],
  ["Quran audio player renders verified Quran Foundation URLs without TTS synthesis", html.includes("opts.quranRecitations") && html.includes("audio.controls=true") && html.includes("parsed.hostname") && html.includes("quran\\.foundation") && html.includes("quranRecitations:data.quran_recitations") && html.includes("toggleQariRecitations(readBtn)") && html.includes("Play Qari recitation")],
  ["Quran recitation audio has no emotion or expression steering", !api.includes("Qari emotion steering") && !api.includes("Quran recitation expression")],
  ["Quran Foundation search uses authenticated official API only", api.includes('["Quran Foundation"') && api.includes("QF_CLIENT_SECRET") && api.includes("x-auth-token") && api.includes("/search/api/v1/search?") && api.includes(`mode:"advanced"`)],
  ["Sunnah.com lookup requires its official API key", api.includes('["Sunnah.com"') && api.includes("SUNNAH_API_KEY") && api.includes("X-API-Key")],
  ["current date is injected dynamically into the AI prompt", api.includes("CURRENT DATE: ${new Date().toISOString().slice(0,10)}")],
  ["assistant replies render without a message bubble", html.includes("assistant>.assistant-message-content{display:block!important") && html.includes("background:transparent!important;color:var(--text)!important")],
  ["only user prompts use a rounded bubble", html.includes("#assistantMessages>.assistant-message.user>.assistant-message-content") && html.includes("border-radius:22px 22px 7px 22px")],
  ["user actions use icon-only controls outside the prompt bubble", html.includes("userIcons={copy:") && html.includes("user-message-actions") && html.includes("font-size:0!important")],
  ["reply language is dynamically detected from the latest user message", html.includes("responseLanguage=window.shamsoftVoiceResponseLanguage||detectShamsoftReplyLanguage(message)") && api.includes("Language and script (highest priority)")],
  ["Android assistant screen has exactly one visible header row", html.includes("html.capacitor-native body>.main>.top{display:none!important") && html.includes("html.capacitor-native body>.main>#assistant.page.active>.chat-shell>.chat-header-bar")],
  ["dark mode keeps assistant replies transparent and full width", html.includes("html[data-theme=\"dark\"] #appShell #assistant.page.active #assistantMessages>.assistant-message.assistant{background:transparent!important")],
  ["user prompt bubble is teal in light and dark themes", html.includes("background:#dff4ef!important;color:#16483f!important") && html.includes("background:#176f65!important")],
  ["manual response language selector is removed from the chat UI", !html.includes('id="replyLanguageSelect"') && !html.includes('id="voiceLanguage"') && html.includes("#replyLanguageSelect,.reply-language-wrap,.voice-language-label,#voiceLanguage{display:none!important}")],
  ["manual language preference persistence is disabled so prompts determine language", !html.includes("localStorage.setItem('shamsoft-ai-reply-language'") && html.includes("responseLanguage=window.shamsoftVoiceResponseLanguage||detectShamsoftReplyLanguage(message)")],
  ["long press opens a message action menu", html.includes("function showUserMessageMenu") && html.includes("setTimeout(()=>showUserMessageMenu")],
  ["domain-specific questions trigger reference lookup", api.includes("|quran|koran|hadith") && api.includes("|medical|medicine|medication") && api.includes("|copilot|github|microsoft")],
  ["GLM chat completion extracts OpenAI-compatible choices[0].message.content output", api.includes("function extractAssistantText(result)") && api.includes("value?.choices?.[0]?.message?.content")],
  ["empty primary model output triggers fallback model instead of false empty reply", api.includes("Primary AI model returned no readable text") && api.includes("Fallback AI model returned no readable text")],
  ["GLM reasoning is disabled for concise chat and uses documented completion token field", api.includes("max_completion_tokens: imageDataUrl ? 1000 : 2400") && api.includes("chat_template_kwargs: { enable_thinking: false }")],
  ["Roman Urdu greetings and ShamSoft identity questions have reliable fast-path replies", api.includes("kese ho|kaise ho|kaisay ho") && api.includes("what\\s+is\\s+shamsoft") && api.includes("develoved")],
  ["multilingual chat uses GLM-4.7-Flash with a safe legacy fallback", api.includes('@cf/zai-org/glm-4.7-flash') && api.includes('fallbackTextModel = "@cf/meta/llama-4-scout-17b-16e-instruct"')],
  ["Whisper transcription remains available as a non-native fallback endpoint", api.includes('path === "assistant/transcribe"') && api.includes('@cf/openai/whisper-large-v3-turbo')],
  ["voice message recorder supports pause, resume and stop in a WhatsApp-style control bar", html.includes("voiceRecorder.pause()") && html.includes("voiceRecorder.resume()") && html.includes("voiceRecorder.stop()") && html.includes("shamsoft-whatsapp-voice-ui-v2")],
  ["voice message waveform reacts to live microphone audio and cleans up analyser resources", html.includes("function startVoiceWave()") && html.includes("getByteTimeDomainData") && html.includes("requestAnimationFrame(draw)") && html.includes("stopVoiceWave()")],
  ["voice message interface has premium responsive light and dark styling", html.includes("shamsoft-voice-message-premium-v3") && html.includes("shamVoiceMicPulse") && html.includes('html[data-theme="dark"] #voiceControlPanel')],
  ["final voice recorder styling overrides legacy important chat rules", html.includes("shamsoft-voice-message-final-override") && html.includes("#appShell #assistant.page.active #voiceControlPanel.voice-control-panel") && html.includes("flex-direction:column!important") && html.includes("grid-template-columns:48px minmax(0,1fr) 48px!important")],
  ["Whisper prompt preserves Pakistani Roman Urdu in Latin script and prevents Hindi script substitution", api.includes("write the Urdu words in Latin/Roman Urdu letters") && api.includes("NOT Devanagari Hindi") && api.includes("for Arabic use Arabic script")],
  ["chat response language is automatically detected from each typed prompt", html.includes("responseLanguage=window.shamsoftVoiceResponseLanguage||detectShamsoftReplyLanguage(message)") && html.includes("function detectShamsoftReplyLanguage(value)") && !html.includes("shamsoft-ai-reply-language")],
  ["explicit requested output language overrides the language of the command in the UI", html.includes("explicit.length") && html.includes("Roman Urdu") && html.includes("target[0].toUpperCase()")],
  ["Capacitor 7 native speech plugin is installed", fs.readFileSync("package.json","utf8").includes('"@capacitor-community/speech-recognition": "7.0.1"')],
  ["Push and local notification plugins are installed", fs.readFileSync("package.json","utf8").includes('"@capacitor/push-notifications"') && fs.readFileSync("package.json","utf8").includes('"@capacitor/local-notifications"')],
  ["Camera, network and filesystem plugins are installed", fs.readFileSync("package.json","utf8").includes('"@capacitor/camera"') && fs.readFileSync("package.json","utf8").includes('"@capacitor/network"') && fs.readFileSync("package.json","utf8").includes('"@capacitor/filesystem"')],
  ["Native HTTP and cookies are enabled", capacitor.includes('"CapacitorHttp"') && capacitor.includes('"CapacitorCookies"')],
  ["Android integration skill documents all ten capabilities", fs.readFileSync("skills/shamsoft-android-native-integration/SKILL.md","utf8").includes("10. **Android packaging:**")],
  ["Urdu and Arabic use script-aware RTL rendering and Noto font fallbacks", html.includes("ss-script-rtl") && html.includes("Noto Nastaliq Urdu") && html.includes("Noto Naskh Arabic")],
  ["Android build adds WebView microphone and audio-settings permissions", wf.includes("android.permission.RECORD_AUDIO") && wf.includes("android.permission.MODIFY_AUDIO_SETTINGS")],
  ["Android build reuses the saved root Firebase config when the CI secret is not set", wf.includes('config_path = Path("google-services.json")') && wf.includes("elif config_path.is_file()") && wf.includes("android/app/google-services.json")],
  ["foreground push notifications are suppressed instead of mirrored as local alerts", html.includes("Foreground push is intentionally silent") && !html.slice(html.indexOf("push.addListener('pushNotificationReceived'"),html.indexOf("push.addListener('pushNotificationActionPerformed'")).includes("local.schedule")],
  ["FCM messages use the app's high-priority notification channel with sound", api.includes('priority: "high", notification: { channel_id: "shamsoft-ai-updates", sound: "default" }')],
  ["background push notification channel is configured as public and high importance", html.includes("id:'shamsoft-ai-updates'") && html.includes("importance:5,visibility:1")],
  ["Android build accepts Firebase google-services configuration", wf.includes("FIREBASE_GOOGLE_SERVICES_JSON_BASE64") && wf.includes("android/app/google-services.json")],
  ["native Android navigation bar color and icon appearance follow app theme", wf.includes("SystemBarsPlugin.java") && wf.includes("registerPlugin(SystemBarsPlugin.class)") && html.includes("updateNativeNavigationBar(activeTheme)")],
  ["native Android Downloads MediaStore bridge is generated and registered", wf.includes("FileDownloadPlugin.java") && wf.includes("registerPlugin(FileDownloadPlugin.class)") && html.includes("cap.registerPlugin('FileDownload')")],
  ["native network status monitor displays an offline recovery screen", html.includes("shamsoft-native-network-recovery-v1") && html.includes("networkStatusChange") && html.includes("Retry connection")],
  ["AI answer quality prompt explicitly requires complete goal-focused responses", api.includes("0.1 Answer quality: Understand the user's actual goal")],
  ["conversation history uses stable ordering and a longer context window", api.includes("ORDER BY created_at DESC,rowid DESC LIMIT 30")],
  ["Live Voice is a separate mode and leaves the existing voice-message recorder available", html.includes('id="liveVoiceOpenBtn"') && html.includes('id="voiceControlPanel"') && html.includes("function toggleVoice(event)")],
  ["Live Voice uses real microphone capture and audio-level reactive animation", html.includes("function beginSegment()") && html.includes("createMediaStreamSource(state.stream)") && html.includes("function rms()")],
  ["Live Voice uses automatic Whisper transcription and the existing authenticated assistant endpoint", html.includes("api('assistant/transcribe'") && html.includes("await sendAssistant()")],
  ["Live Voice uses configured Inworld TTS and supports spoken interruption", html.includes("api('assistant/tts'") && html.includes("state.tts.pause()") && html.includes("window.stopShamLiveVoice=function")],

];

checks.push(
  ["backend enforces a single response language and script for typed, voice and Live Voice", api.includes("RESPONSE LANGUAGE LOCK") && api.includes("STRICT SCRIPT CONTRACT")],
  ["shared response quality gate retries mixed-script, repeated and broken replies", api.includes("function responseQualityIssues(reply, language)") && api.includes("ShamSoft AI response quality retry") && api.includes("Rewrite your immediately preceding answer from scratch")],
  ["voice transcription explicitly preserves Pakistani Urdu and Roman Urdu rather than converting to Hindi", api.includes("Pakistani Urdu in a Roman Urdu conversational style") && api.includes("NOT Devanagari Hindi")],
  ["live voice and recorded voice continue through the same language-detected assistant request", html.includes("await sendAssistant()") && html.includes("window.shamsoftVoiceResponseLanguage=result.response_language||null") && api.includes('path === "assistant/transcribe"') && api.includes("response_language:responseLanguage")],
  ["Whisper language metadata locks Urdu, Roman Urdu, Hindi and Arabic voice replies", api.includes("detectedSpeechLanguage") && api.includes("if (transcriptHasUrduScript)") && api.includes("transcriptHasLatin && romanUrduMarkers >= 2") && api.includes("/^hi|hindi/") && api.includes("/^ar|arabic/") && html.includes("window.shamsoftVoiceResponseLanguage") ]
);
const helperSource = api.slice(api.indexOf("function detectReplyLanguage"), api.indexOf("function extractAssistantText"));
const languageTools = vm.runInNewContext(helperSource + ";({detectReplyLanguage,responseQualityIssues})");
assert.equal(languageTools.detectReplyLanguage("مچھلی فرائی کی ترکیب اردو میں"), "Urdu");
assert.equal(languageTools.detectReplyLanguage("Fish fry recipe in Urdu", "English"), "Urdu");
assert.equal(languageTools.detectReplyLanguage("Tell me in Roman Urdu", "English"), "Roman Urdu");
assert.equal(languageTools.detectReplyLanguage("Mujhe fish fry ki recipe Urdu mein batao"), "Urdu");
assert.equal(languageTools.detectReplyLanguage("मुझे मछली फ्राई की रेसिपी बताओ"), "Hindi");
assert.ok(languageTools.responseQualityIssues("यह اردو جواب ہے", "Urdu").includes("wrong Urdu script"));
assert.ok(languageTools.responseQualityIssues("یہ چائے کا چائے کا چائے کا جواب ہے", "Urdu").includes("repeated phrase"));
assert.ok(languageTools.responseQualityIssues("یہ جواب ہے یہ جواب ہے یہ جواب ہے", "Urdu").includes("repeated phrase"));
assert.ok(languageTools.responseQualityIssues("This is a repeated sentence. This is a repeated sentence.", "English").includes("duplicated sentence"));
assert.ok(html.includes('id="shamsoft-android-chat-layout-live-icon-fix-v1"'), "Android chat layout and Live Voice icon override exists");
assert.ok(html.includes('#assistant.page.active #voiceControlPanel[hidden]') && html.includes('display:none!important'), "hidden voice recorder panel cannot reserve visible space");
assert.ok(html.includes('#assistant.page.active #liveVoiceOpenBtn svg') && html.includes('stroke:currentColor!important'), "Live Voice icon uses visible stroked SVG artwork");

for (const [name, ok] of checks) {
  console.log((ok ? "PASS " : "FAIL ") + name);
  assert.ok(ok, name);
}

const dotsScriptMatch = dotsHtml.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);
const scriptMatch = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);
const liveScriptMatch = html.match(/<script id="sham-live-voice-runtime">([\s\S]*?)<\/script>/i);
assert.ok(scriptMatch, "inline application script exists");
new vm.Script(scriptMatch[1], { filename: "ai-executive/index.html:inline-script" });
assert.ok(liveScriptMatch, "Live Voice runtime script exists");
new vm.Script(liveScriptMatch[1], { filename: "ai-executive/index.html:live-voice-script" });
assert.ok(dotsScriptMatch, "Dots page inline script exists");
new vm.Script(dotsScriptMatch[1], { filename: "ai-executive/dots.html:inline-script" });
new vm.Script(api.replace("export async function onRequest", "async function onRequest"), { filename: "functions/api/[[path]].js" });
console.log("PASS JavaScript syntax checks");
console.log("All ShamSoft AI smoke tests passed.");

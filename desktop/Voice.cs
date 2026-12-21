using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Speech.Synthesis;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

internal sealed partial class EchoWindow
{
    private const string VoicePrefix = "echo:voice:";
    private const int MaxVoiceBytes = 2 * 1024 * 1024;
    private readonly SemaphoreSlim voiceSlot = new SemaphoreSlim(1, 1);
    // Accessed only on the WebView UI thread. Discard stale replies after reload.
    private int voicePage, voicePending;

    private async void HandleVoice(string message)
    {
        int split = message.IndexOf(':', VoicePrefix.Length);
        if(split <= VoicePrefix.Length || split > VoicePrefix.Length + 9)return;
        string id = message.Substring(VoicePrefix.Length, split - VoicePrefix.Length);
        if(!Regex.IsMatch(id, @"\A[1-9][0-9]{0,8}\z"))return;
        string text = message.Substring(split + 1);
        string wav = "";
        int page = voicePage;
        if(voicePending < 10 && text.Length > 0 && text.Length <= 240 &&
            Regex.IsMatch(text, @"[A-Za-zÀ-ÖØ-öø-ɏḀ-ỿ]") &&
            Regex.IsMatch(text, @"\A[A-Za-zÀ-ÖØ-öø-ɏḀ-ỿ\u0300-\u036F0-9 .,!?;:'""‘’“”()%&…–—-]+\z"))
        {
            voicePending++;
            try
            {
                await voiceSlot.WaitAsync();
                try
                {
                    if(page == voicePage && !shuttingDown)
                        wav = await Task.Run(() => SpeakEnglish(text));
                }
                finally { voiceSlot.Release(); }
            }
            catch(Exception) { wav = ""; }
            finally { voicePending--; }
        }
        if(shuttingDown || IsDisposed || page != voicePage)return;
        try
        {
            var core = view.CoreWebView2;
            if(core != null && core.Source == Home)
                core.PostWebMessageAsString(VoicePrefix + id + ":" + wav);
        }
        catch(InvalidOperationException) { }
        catch(COMException) { }
    }

    private static string SpeakEnglish(string text)
    {
        using(var synth = new SpeechSynthesizer())
        {
            VoiceInfo voice = null;
            foreach(var installed in synth.GetInstalledVoices())
            {
                var info = installed.VoiceInfo;
                if(!installed.Enabled || info.Culture.TwoLetterISOLanguageName != "en")continue;
                if(voice == null)voice = info;
                if(info.Culture.Name == "en-US"){voice = info;break;}
            }
            if(voice == null)return "";
            synth.SelectVoice(voice.Name);
            // Fixed capacity bounds the WAV even for unexpectedly long pronunciations.
            byte[] data = new byte[MaxVoiceBytes];
            using(var stream = new MemoryStream(data))
            {
                stream.SetLength(0);
                synth.SetOutputToWaveStream(stream);
                synth.Speak(text);
                synth.SetOutputToNull();
                if(stream.Length <= 44 || stream.Length > MaxVoiceBytes)return "";
                return Convert.ToBase64String(data, 0, (int)stream.Length);
            }
        }
    }
}

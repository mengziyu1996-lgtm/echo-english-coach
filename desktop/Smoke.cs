#if ECHO_TEST
using System;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

// Runs only when built with -TestApp. No real voice input or model requests.
internal sealed partial class EchoWindow
{
    void Log(string text){File.AppendAllText(Path.Combine(Program.Data,"result.txt"),text+"\r\n");}
    async Task Take(CoreWebView2 core,string name){
        await Task.Delay(380);
        using(var file=File.Create(Path.Combine(Program.Data,name+".png")))
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
    }
    async Task Expect(CoreWebView2 core,string js,int attempts){
        for(int n=0;n<attempts;n++){
            if(await core.ExecuteScriptAsync("Boolean("+js+")")=="true")return;
            await Task.Delay(180);
        }
        throw new InvalidOperationException("Check failed: "+js);
    }
    void HookTests(CoreWebView2 core){
        core.IsMuted=true;
        core.NavigationCompleted+=async (s,e)=>{
            bool failed=false;
            try{
                Log("Navigated "+e.IsSuccess+" "+core.Source);
                await Expect(core,@"document.querySelector('#dailyPanel').dataset.state==='off' && document.querySelectorAll('.track').length===7",35);
                await core.ExecuteScriptAsync(@"document.querySelector('#playlist .track:last-child').click();document.querySelector('#logicMode').click()");
                await Expect(core,@"document.querySelector('.logicIntro') && document.querySelector('#listenTitle').innerText==='学术会议'",10);
                await Expect(core,@"document.querySelector('#position').textContent.includes(':')",20);
                await Take(core,"listening");
                await core.ExecuteScriptAsync(@"document.querySelector('#play').click()");
                await Expect(core,@"document.querySelectorAll('.passed').length>3",32);
                await core.ExecuteScriptAsync(@"document.querySelector('#play').click()");
                Log("MP3 playback passed");
                await core.ExecuteScriptAsync(@"document.querySelector('#logicBegin').click();document.querySelectorAll('.logicPick').forEach(b=>b.click());document.querySelector('#logicCheck').click()");
                await Expect(core,@"document.querySelectorAll('.logicPath li').length>=3 && document.querySelectorAll('.listenWord').length>0",10);
                await Take(core,"logic");
                await core.ExecuteScriptAsync(@"document.querySelector('#quizMode').click()");
                await Expect(core,@"document.querySelectorAll('.choice').length===3",10);
                Log("Conference listening, logic and vocabulary passed");
                await core.ExecuteScriptAsync("document.querySelector('#gapMode').click()");
                await Expect(core,"document.querySelectorAll('.gapField').length>=2",10);
                await Take(core,"keywords");
                await core.ExecuteScriptAsync("document.querySelector('#gapCheck').click()");
                await Expect(core,"document.querySelector('#gapRetry') && document.querySelector('.gapReview')",10);
                await core.ExecuteScriptAsync("document.querySelector('#retellMode').click()");
                await Expect(core,"document.querySelector('#retellSelf') && document.querySelector('.retellLive')",10);
                await Take(core,"retell");
                await core.ExecuteScriptAsync("document.querySelector('#retellSelf').click();document.querySelectorAll('.selfAssess button:first-child').forEach(b=>b.click());document.querySelector('#retellSave').click();document.querySelector('#skillReport').click()");
                await Expect(core,"document.querySelectorAll('.skillRow').length>=2",10);
                await Take(core,"skillReport");
                await core.ExecuteScriptAsync("document.querySelector('#close').click()");
                Log("Keywords, retelling and skill history passed");
                Log("US voices: "+await core.ExecuteScriptAsync(@"speechSynthesis.getVoices().filter(v=>v.lang==='en-US').map(v=>v.name)"));
                await core.ExecuteScriptAsync(@"window.readTest='starting';
                  import('/player.js').then(({makePlayer})=>{
                    const player=makePlayer({
                      onState:s=>{if(s.completed)window.readTest=s.tts?'browser':'done';},
                      onWave:peaks=>{if(peaks?.some(v=>v>.5))window.hasVoiceAudio=true;},onChange:()=>{},onError:m=>{if(m)window.readTest=m;}
                    });
                    player.load({lines:[['Here is what we found.',''],['However, there is a catch.','']]},null);
                    player.play(0,true);
                  })");
                await Expect(core,@"window.readTest!=='starting'",80);
                Log("Spoken conference example: "+await core.ExecuteScriptAsync("window.readTest"));
                await Expect(core,@"window.readTest==='done' && window.hasVoiceAudio",5);
                foreach(var page in new[]{"vocabulary","reading","writing","reviewBook","conversation","studio"}){
                    await core.ExecuteScriptAsync("document.querySelector('[data-view="+page+"]').click()");
                    await Expect(core,"document.querySelector('#"+page+"').offsetWidth>0 && document.querySelector('#"+page+"').innerText.length>24",10);
                    await Take(core,page);
                    if(page=="vocabulary"){
                        await core.ExecuteScriptAsync("document.querySelector('#wordFlip').click()");
                        await Expect(core,"document.querySelectorAll('[data-rate]').length===3",10);
                        await Take(core,"wordsRevealed");
                        await core.ExecuteScriptAsync("document.querySelector('#wordGoalEdit').click()");
                        await Expect(core,"document.querySelector('#wordGoal') && !document.querySelector('#wordGoal').hidden",10);
                        await Take(core,"dailyGoals");
                        await core.ExecuteScriptAsync("document.querySelector('#close').click()");
                        await core.ExecuteScriptAsync("document.querySelector('#editWordPlan').click()");
                        await Expect(core,"document.querySelector('#planReview').value==='60' && document.querySelector('#planLearn').value==='30'",10);
                        await Take(core,"plan");
                        await core.ExecuteScriptAsync("document.querySelector('#close').click(); document.querySelector('[data-rate=good]').click(); document.querySelector('[data-word-mode=curve]').click()");
                        await Expect(core,"document.querySelectorAll('.curvePoint').length===7",10);
                        await Take(core,"curve");
                        await core.ExecuteScriptAsync("document.querySelector('.curveWord').click()");
                        await Expect(core,"document.querySelector('dialog').open",10);
                        await core.ExecuteScriptAsync("document.querySelector('#close').click(); document.querySelector('#dailyCheckin').click()");
                        await Expect(core,"document.querySelector('#githubSync').offsetWidth>0",10);
                        await Take(core,"syncSettings");
                        await core.ExecuteScriptAsync("document.querySelector('#close').click()");
                        await core.ExecuteScriptAsync(@"import('/progress-merge.js').then(m=>{
                            window.syncSample=m.readSnapshot(localStorage);
                            window.chrome.webview.addEventListener('message',({data})=>{
                                if(!data?.roundTrip)return;
                                window.reordered=JSON.stringify(window.syncSample)!==JSON.stringify(data.roundTrip);
                                window.roundTrip=m.applySnapshot(localStorage,data.roundTrip);
                            });
                        })");
                        await Expect(core,"window.syncSample",10);
                        core.PostWebMessageAsJson("{\"roundTrip\":"+await core.ExecuteScriptAsync("window.syncSample")+"}");
                        await Expect(core,"window.roundTrip",10);
                        Log("Native progress round-trip: "+await core.ExecuteScriptAsync("[window.reordered,window.roundTrip]"));
                        await Expect(core,"!window.roundTrip.dirty && !window.roundTrip.changed",1);
                        await core.ExecuteScriptAsync("document.querySelector('[data-word-mode=ear]').click()");
                        await Expect(core,"document.querySelectorAll('.earChoice').length===4 && !document.querySelector('.wordEnglish')",10);
                        await Expect(core,"document.querySelector('.earTrack span.running')",48);
                        await Take(core,"earWords");
                        await core.ExecuteScriptAsync("document.querySelector('#earReveal').click()");
                        await Expect(core,"document.querySelector('#earNext') && document.querySelector('.wordEnglish')",10);
                        Log("Auditory vocabulary and native pronunciation passed");
                    }
                    Log(page+" loaded");
                }
                await Expect(core,@"navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.AudioWorkletNode && window.isSecureContext",5);
                Log("Secure microphone and worklet APIs available");
                await Expect(core,@"document.querySelector('#appPractice').offsetWidth>0 && document.querySelector('#liveKey').offsetWidth===0 && !document.querySelector('#appStatus').innerText.includes('正在')",85);
                Log("Gemini: "+await core.ExecuteScriptAsync("document.querySelector('#appStatus').textContent"));
                await Take(core,"official");
                await core.ExecuteScriptAsync("document.querySelector('#useLiveApi').click()");
                await Expect(core,@"document.querySelector('#startLive').offsetWidth>0 && document.querySelector('#appPractice').offsetWidth===0",10);
                await Take(core,"apiCall");
                await core.ExecuteScriptAsync("document.querySelector('#useGeminiApp').click()");
                await Expect(core,@"document.querySelector('#appPractice').offsetWidth>0",10);
                if(Array.IndexOf(Environment.GetCommandLineArgs(),"--test-gemini")>=0){
                    await core.ExecuteScriptAsync(@"document.querySelector('[data-view=conversation]').click();document.querySelector('#input').value='/live';document.querySelector('#form').requestSubmit()");
                    await Expect(core,@"!document.querySelector('#appComplete').hidden && document.querySelector('#appPractice').offsetWidth>0 && document.querySelector('#call').hidden",90);
                    Log("Official app /live: "+await core.ExecuteScriptAsync("document.querySelector('#appStatus').textContent"));
                    await Take(core,"launched");
                }
                await core.ExecuteScriptAsync(@"document.querySelector('#router').click()");
                await Expect(core,@"document.querySelectorAll('.route').length===5 && !document.querySelector('#refreshModels').disabled",90);
                Log(await core.ExecuteScriptAsync(@"Array.from(document.querySelectorAll('.modelField select')).map(s=>[s.id,s.options.length])"));
                await Take(core,"quota");
                Log(await core.ExecuteScriptAsync(@"document.querySelector('#content').innerText"));
                await core.ExecuteScriptAsync(@"const picker=document.querySelector('#model-claude');picker.value='opus';picker.dispatchEvent(new Event('change'));document.querySelector('#saveModels').click();");
                await Expect(core,@"document.querySelector('#routeName').textContent==='Opus'",5);
                await core.ExecuteScriptAsync(@"document.querySelector('#router').click()");
                await Expect(core,@"document.querySelector('#model-claude').value==='opus'",5);
                await core.ExecuteScriptAsync(@"document.querySelector('.modelBottom .link').click();document.querySelector('#saveModels').click()");
                await Expect(core,@"document.querySelector('#routeName').textContent.includes('自动')",5);
                Log("Model selection and reset passed");
                // Exercise the real worklet and playback inside the packaged WebView2.
                // Both media input and the remote service are synthetic.
                await core.ExecuteScriptAsync(@"document.querySelector('#close').click();
                  window.audioTest='starting';
                  (async()=>{
                    const {createLive}=await import('/live.js');
                    const ctx=new AudioContext(), dest=ctx.createMediaStreamDestination();
                    const osc=ctx.createOscillator();osc.connect(dest);osc.start();
                    navigator.mediaDevices.getUserMedia=async()=>dest.stream;
                    let received=false, played=false, sent=false;
                    window.WebSocket=class {
                      static OPEN=1;
                      constructor(){this.readyState=1; setTimeout(()=>this.onopen?.(),1);}
                      send(line){
                        const m=JSON.parse(line);
                        if(m.setup)this.reply({setupComplete:{}});
                        if(m.realtimeInput?.text)this.reply({serverContent:{outputTranscription:{text:'Ready'}}});
                        const audio=m.realtimeInput?.audio;
                        if(!sent && audio?.data && atob(audio.data).length===1280){
                          sent=true;
                          this.reply({serverContent:{modelTurn:{parts:[{inlineData:{data:audio.data,mimeType:'audio/pcm;rate=24000'}}]}}});
                        }
                      }
                      reply(data){setTimeout(()=>this.onmessage?.({data:JSON.stringify(data)}),1);}
                      close(){this.readyState=3;}
                    };
                    const call=createLive({
                      getToken:async()=>({token:'test',model:'mock'}),instruction:'test',opening:'go',
                      onLevel:()=>{}, onText:(_,t)=>{received=t==='Ready';},
                      onState:s=>{if(s==='speaking'){played=true;setTimeout(()=>{call.mute(true);call.stop();},60);}},
                      onEnd:r=>{osc.stop();ctx.close(); window.audioTest=r||(received&&played&&sent?'pass':'fail');}
                    });
                    await call.start();
                  })().catch(e=>window.audioTest=String(e));");
                await Expect(core,"window.audioTest!=='starting'",40);
                Log("WebView2 simulated Live: "+await core.ExecuteScriptAsync(@"window.audioTest"));
                await Expect(core,"window.audioTest==='pass'",1);
                Log("PASS");
            }catch(Exception ex){
                Log(ex.ToString());
                failed=true;
            }
            if(failed)await Take(core,"failed");
            Close();
        };
    }
}
#endif

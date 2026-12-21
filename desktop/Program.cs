using System;
using System.Drawing;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Echo 英语陪练")]
[assembly: AssemblyProduct("Echo English")]
[assembly: AssemblyVersion("1.6.1.0")]

internal static class Program
{
    public static string Root;
    public static string Data;
    public static bool Live;
    public static EventWaitHandle ShowLive;
    public const string Title = "Echo · 英语陪练 1.6.1";
    [STAThread]
    public static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EchoEnglish");
        Live = Array.IndexOf(args, "--live") >= 0;
#if ECHO_TEST
        Data = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "TestProfile");
#endif
        try
        {
            bool own;
            using (ShowLive = new EventWaitHandle(false, EventResetMode.AutoReset,
#if ECHO_TEST
                @"Local\EchoEnglishLive_927CB88B_test"))
#else
                @"Local\EchoEnglishLive_927CB88B_app16"))
#endif
            using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset,
                @"Local\EchoEnglishWindow_927CB88B" +
#if ECHO_TEST
                "_test",
#else
                "_app16",
#endif
                out own))
            {
                if (!own) { if (Live) ShowLive.Set(); signal.Set(); return; }
                Directory.CreateDirectory(Data);
                Root = DeployFiles();
                AppDomain.CurrentDomain.AssemblyResolve += FindLibrary;
                Run(signal);
            }
        }
        catch(Exception ex)
        {
#if ECHO_TEST
            File.WriteAllText(Path.Combine(Data, "failure.txt"), ex.ToString());
#else
            MessageBox.Show("无法启动 Echo，请检查 WebView2 运行环境和本机目录权限。\n" + ex.Message,
                Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
#endif
        }
    }

    private static Assembly FindLibrary(object sender, ResolveEventArgs args)
    {
        string name = new AssemblyName(args.Name).Name;
        if (name != "Microsoft.Web.WebView2.WinForms" && name != "Microsoft.Web.WebView2.Core") return null;
        return Assembly.LoadFrom(Path.Combine(Root, name + ".dll"));
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run(EventWaitHandle signal)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(Root);
        using (var window = new EchoWindow(signal)) Application.Run(window);
    }

    // Only entries in the embedded archive are loaded. Verify the payload
    // on every launch, restoring missing or damaged files from the executable.
    private static string DeployFiles()
    {
        using (var payload = Assembly.GetExecutingAssembly().GetManifestResourceStream("Echo.zip"))
        using (var sha = SHA256.Create())
        {
            string version = BitConverter.ToString(sha.ComputeHash(payload),0,10).Replace("-","");
            string root = Path.Combine(Data, "app", version);
            Directory.CreateDirectory(root);
            payload.Position = 0;
            using (var archive = new ZipArchive(payload, ZipArchiveMode.Read))
            {
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string path = Path.GetFullPath(Path.Combine(root, entry.FullName));
                    if (!path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Invalid package path");
                    if (entry.Name == "") continue;
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    byte[] bytes;
                    using(var input = entry.Open())
                    using(var buf = new MemoryStream())
                    {
                        input.CopyTo(buf);
                        bytes = buf.ToArray();
                    }
                    if (File.Exists(path) && new FileInfo(path).Length == bytes.Length)
                    {
                        using(var file = File.OpenRead(path))
                            if (Convert.ToBase64String(sha.ComputeHash(file)) ==
                                Convert.ToBase64String(sha.ComputeHash(bytes))) continue;
                    }
                    File.WriteAllBytes(path, bytes);
                }
            }
            return root;
        }
    }
}

// The job contains the SDK process and any CLI it launches, never WebView2.
// Closing the last handle cleans up even if Windows ends the app unexpectedly.
internal sealed class ProcessJob : IDisposable
{
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)]
    private static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] private static extern bool SetInformationJobObject(IntPtr h, int type, IntPtr data, int size);
    [DllImport("kernel32.dll")] private static extern bool AssignProcessToJobObject(IntPtr h, IntPtr process);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    IntPtr handle;
    public void Attach(Process process)
    {
        handle=CreateJobObject(IntPtr.Zero,null);
        if(handle==IntPtr.Zero)return;
        // x64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION, BasicLimitInformation.LimitFlags.
        var data=new byte[144];
        Buffer.BlockCopy(BitConverter.GetBytes(0x2000),0,data,16,4);
        var pointer=Marshal.AllocHGlobal(data.Length);
        try
        {
            Marshal.Copy(data,0,pointer,data.Length);
            if(!SetInformationJobObject(handle,9,pointer,data.Length) ||
               !AssignProcessToJobObject(handle,process.Handle)) Dispose();
        }
        finally { Marshal.FreeHGlobal(pointer); }
    }
    public void Dispose()
    {
        if(handle!=IntPtr.Zero)CloseHandle(handle);
        handle=IntPtr.Zero;
    }
}

internal sealed partial class EchoWindow : Form
{
    const string Host = "echo.english.example";
    const string Home = "https://" + Host + "/index.html";
    private readonly WebView2 view = new WebView2();
    private readonly System.Windows.Forms.Timer wake = new System.Windows.Forms.Timer();
    private readonly ProcessJob job = new ProcessJob();
    private Process worker;
    private StreamWriter pipe;
    private bool shuttingDown;
    private bool loaded, geminiReady, openingGemini;
    private bool syncWaiting, finishingSync;
    private static readonly Encoding Utf8 = new UTF8Encoding(false);
    public EchoWindow(EventWaitHandle signal)
    {
        Text=Program.Title;
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(246,246,240);
        StartPosition=FormStartPosition.CenterScreen;
        AutoScaleMode=AutoScaleMode.None;
        var area=Screen.PrimaryScreen.WorkingArea;
        float scale;
        using(var g=Graphics.FromHwnd(IntPtr.Zero))scale=g.DpiX/96f;
        MinimumSize=new Size(Math.Min(area.Width,(int)(760*scale)),Math.Min(area.Height,(int)(570*scale)));
        Size=new Size(Math.Min(area.Width,(int)(1240*scale)),Math.Min(area.Height,(int)(855*scale)));
        if(area.Width<1140*scale || area.Height<780*scale) WindowState=FormWindowState.Maximized;
        view.Dock=DockStyle.Fill;
        view.DefaultBackgroundColor=BackColor;
        Controls.Add(view);
        wake.Interval=250;
        wake.Tick+=delegate {
            if(signal.WaitOne(0)){
                if(WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
                Show(); Activate(); BringToFront();
            }
            if(loaded && geminiReady && (Program.Live || Program.ShowLive.WaitOne(0))){
                Program.Live=false;
                view.CoreWebView2.PostWebMessageAsString("echo:gemini:wake");
            }
        };
        wake.Start();
        Shown+=async delegate {
            try
            {
                StartWorker();
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Data,"profile"));
                if(shuttingDown)return;
                await view.EnsureCoreWebView2Async(env);
                if(shuttingDown)return;
                Configure(view.CoreWebView2);
            }
            catch(Exception ex) { StartupFailed(ex); }
        };
    }
    void StartupFailed(Exception ex)
    {
        if(shuttingDown)return;
#if ECHO_TEST
        File.WriteAllText(Path.Combine(Program.Data,"failure.txt"),ex.ToString());
#else
        MessageBox.Show(this,"Echo 启动失败，请检查 Microsoft Edge WebView2 运行环境。\n"+ex.Message,Text);
#endif
        Close();
    }
    private void Configure(CoreWebView2 core)
    {
        core.SetVirtualHostNameToFolderMapping(Host, Path.Combine(Program.Root,"public"),CoreWebView2HostResourceAccessKind.Deny);
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.Settings.IsWebMessageEnabled=true;
        core.Settings.IsBuiltInErrorPageEnabled=false;
        core.NavigationStarting+=(s,e)=>{if(e.Uri!=Home)e.Cancel=true;else{loaded=false;geminiReady=false;voicePage++;}};
        core.NewWindowRequested+=(s,e)=>{
            e.Handled=true;
            if(e.IsUserInitiated && (e.Uri=="https://aistudio.google.com/apikey" ||
                e.Uri=="https://gemini.google/desktop/"))
            {
                try{ Process.Start(new ProcessStartInfo(e.Uri){UseShellExecute=true}); }catch{}
            }
        };
        core.PermissionRequested+=(s,e)=>{
            if(e.PermissionKind!=CoreWebView2PermissionKind.Microphone ||
               !(String.Equals(e.Uri, "https://"+Host, StringComparison.OrdinalIgnoreCase) ||
                 e.Uri.StartsWith("https://"+Host+"/",StringComparison.OrdinalIgnoreCase)))
                e.State=CoreWebView2PermissionState.Deny;
        };
        core.WebMessageReceived+=(s,e)=>{
            if(e.Source!=Home||core.Source!=Home)return;
            var json=e.WebMessageAsJson;
            if(json.Length>17*1024*1024 || (json.Length>160000 && !json.StartsWith("{",StringComparison.Ordinal)) || json.IndexOfAny(new char[]{'\r','\n'})>=0)return;
            if(json.StartsWith("\""+VoicePrefix,StringComparison.Ordinal)){
                HandleVoice(e.TryGetWebMessageAsString());
                return;
            }
            // The only native launch command is a literal string. No caller-supplied
            // paths, arguments, account details or study content cross this channel.
            if(json=="\"echo:gemini:ready\""){geminiReady=true;return;}
            if(json=="\"echo:gemini:check\""){HandleGemini(false);return;}
            if(json=="\"echo:gemini:open\""){HandleGemini(true);return;}
            if(json.StartsWith("\"echo:sync:",StringComparison.Ordinal)){
                string status=e.TryGetWebMessageAsString();
                syncWaiting=status=="echo:sync:waiting";
                Text=Program.Title+(syncWaiting?(finishingSync?" · 正在同步，完成后关闭":" · 进度待同步"):
                    status=="echo:sync:saved"?" · 进度已同步":
                    status=="echo:sync:failed"?" · 同步未完成":"");
                if(finishingSync && !syncWaiting)BeginInvoke((Action)Close);
                return;
            }
            if(!json.StartsWith("{",StringComparison.Ordinal))return;
            try
            {
                if(pipe==null || worker.HasExited){SendUnavailable();return;}
                pipe.WriteLine(json);
            }
            catch(IOException){SendUnavailable();}
            catch(InvalidOperationException){SendUnavailable();}
        };
        core.NavigationCompleted+=(s,e)=>{
            loaded=e.IsSuccess;
            if(!e.IsSuccess)StartupFailed(new Exception(e.WebErrorStatus.ToString()));
        };
#if ECHO_TEST
        HookTests(core);
#endif
        core.Navigate(Home);
    }
    private async void HandleGemini(bool launch)
    {
        if(launch && openingGemini)return;
        if(launch)openingGemini=true;
        string result="failed";
        try{
            result=await System.Threading.Tasks.Task.Run(()=>launch?GeminiLauncher.Open():GeminiLauncher.Check());
        }catch(Exception){}
        finally{if(launch)openingGemini=false;}
        if(shuttingDown || IsDisposed || view.CoreWebView2==null || view.CoreWebView2.Source!=Home)return;
        view.CoreWebView2.PostWebMessageAsString("echo:gemini:"+(launch?"open:":"check:")+result);
    }
    private void SendUnavailable()
    {
        if(!shuttingDown && view.CoreWebView2!=null && view.CoreWebView2.Source==Home)
            view.CoreWebView2.PostWebMessageAsJson("{\"offline\":true}");
    }
    private void Send(string line)
    {
        if(shuttingDown || !IsHandleCreated || IsDisposed)return;
        try
        {
            BeginInvoke((Action)delegate{
                if(shuttingDown || view.CoreWebView2==null || view.CoreWebView2.Source!=Home)return;
                if(line==null)SendUnavailable();
                else if(line.StartsWith("{") && line.Length<17*1024*1024)
                    view.CoreWebView2.PostWebMessageAsJson(line);
            });
        }catch(InvalidOperationException){}
    }
    private void StartWorker()
    {
        string node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
        if(!File.Exists(node))
        {
            node=null;
            foreach(string dir in (Environment.GetEnvironmentVariable("PATH")??"").Split(';'))
            {
                string path=dir.Trim().Trim('"');
                if(!Path.IsPathRooted(path))continue;
                var candidate=Path.Combine(path,"node.exe");
                if(File.Exists(candidate)){node=candidate;break;}
            }
        }
        if(node==null)return;
        var info=new ProcessStartInfo(node,"src/desktop.js") {
            WorkingDirectory=Program.Root,CreateNoWindow=true,UseShellExecute=false,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Utf8,StandardErrorEncoding=Utf8
        };
        info.EnvironmentVariables["ECHO_START_LIVE"]="0";
#if ECHO_TEST
        info.EnvironmentVariables["ECHO_NO_DAILY"]="1";
        info.EnvironmentVariables.Remove("ECHO_CONNECT_OWNER");
#endif
        info.EnvironmentVariables.Remove("NODE_OPTIONS");
        info.EnvironmentVariables.Remove("NODE_PATH");
        worker=new Process();
        worker.StartInfo=info;
        worker.OutputDataReceived+=(s,e)=>Send(e.Data);
        worker.ErrorDataReceived+=delegate{}; // Never persist provider diagnostics or user text.
        try{
            worker.Start();
            job.Attach(worker);
            pipe=new StreamWriter(worker.StandardInput.BaseStream,Utf8){AutoFlush=true};
            worker.BeginOutputReadLine();
            worker.BeginErrorReadLine();
        }catch(System.ComponentModel.Win32Exception){pipe=null;}
    }
    // Give a pending batch a chance to finish. Closing again, logging off,
    // or a network timeout always lets the user leave with the local copy.
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if(e.Cancel || finishingSync || !syncWaiting || !loaded || e.CloseReason!=CloseReason.UserClosing)return;
        if(view.CoreWebView2==null || view.CoreWebView2.Source!=Home || pipe==null)return;
        finishingSync=true;
        e.Cancel=true;
        Text=Program.Title+" · 正在同步，完成后关闭";
        var deadline=new System.Windows.Forms.Timer { Interval=15000 };
        deadline.Tick+=(s,args)=>{deadline.Dispose();if(!IsDisposed)Close();};
        FormClosed+=(s,args)=>deadline.Dispose();
        deadline.Start();
        try { view.CoreWebView2.PostWebMessageAsString("echo:sync:flush"); }
        catch(InvalidOperationException){e.Cancel=false;}
    }
    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        shuttingDown=true;
        wake.Dispose();
        try{if(pipe!=null)pipe.Close();}catch(IOException){}
        job.Dispose();
        if(worker!=null){
            try{if(!worker.WaitForExit(350))worker.Kill();}catch{}
            worker.Dispose();
        }
        view.Dispose();
        base.OnFormClosed(e);
    }
}

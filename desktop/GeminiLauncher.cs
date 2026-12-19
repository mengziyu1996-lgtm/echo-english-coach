using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;

// This interface never accepts a filename, arguments, URL or account data.
internal static class GeminiLauncher
{
    public static string Check() { return Locate(false); }
    public static string Open() { return Locate(true); }

    private static string Locate(bool launch)
    {
        bool found = false;
        foreach (var folder in new[] { Environment.SpecialFolder.LocalApplicationData,
                                       Environment.SpecialFolder.ProgramFiles,
                                       Environment.SpecialFolder.ProgramFilesX86 })
        {
            string root = Environment.GetFolderPath(folder);
            if (String.IsNullOrEmpty(root)) continue;
            string file = Path.Combine(root, "Google", "Gemini", "Gemini.exe");
            if (!File.Exists(file)) continue;
            found = true;
            try
            {
                // Hold the file open without write/delete sharing through startup.
                using (var stream = File.Open(file, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    if (!IsOfficial(stream)) continue;
                    if (!launch) return "available";
                    try
                    {
                        if (FocusExisting(file)) return "focused";
                        var start = new ProcessStartInfo(file) {
                            UseShellExecute = false,
                            WorkingDirectory = Path.GetDirectoryName(file)
                        };
                        foreach (string key in new[] { "ECHO_LIVE_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY",
                                                       "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "CODEX_API_KEY" })
                            start.EnvironmentVariables.Remove(key);
                        using (Process child = Process.Start(start))
                            return child == null ? "failed" : "launched";
                    }
                    catch (Exception) { return "failed"; }
                }
            }
            catch (Exception) { /* Skip inaccessible or unverifiable installations. */ }
        }
        return found ? "untrusted" : "missing";
    }

    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();

    private static bool FocusExisting(string stub)
    {
        var candidates = Process.GetProcessesByName("Gemini");
        try
        {
            foreach (var candidate in candidates)
            {
                try
                {
                    var window = candidate.MainWindowHandle;
                    if (window == IntPtr.Zero) continue;
                    string path = candidate.MainModule.FileName;
                    if (!String.Equals(path, stub, StringComparison.OrdinalIgnoreCase))
                    {
                        // Google runs the window from a versioned app-<version> subdirectory.
                        var dir = Path.GetDirectoryName(path);
                        if (!String.Equals(Path.GetFileName(path), "Gemini.exe", StringComparison.OrdinalIgnoreCase)
                            || !String.Equals(Path.GetDirectoryName(dir), Path.GetDirectoryName(stub), StringComparison.OrdinalIgnoreCase)
                            || !Path.GetFileName(dir).StartsWith("app-", StringComparison.OrdinalIgnoreCase)) continue;
                        using (var stream = File.OpenRead(path))
                            if (!IsOfficial(stream)) continue;
                    }
                    if (IsIconic(window)) ShowWindowAsync(window, 9); // SW_RESTORE
                    if (SetForegroundWindow(window) || GetForegroundWindow() == window) return true;
                }
                catch (Exception) { /* Processes can exit or update during enumeration. */ }
            }
            return false;
        }
        finally { foreach (var candidate in candidates) candidate.Dispose(); }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct TrustFile
    {
        public uint Size;
        public IntPtr Path, Handle, Subject;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct TrustData
    {
        public uint Size;
        public IntPtr Policy, Client;
        public uint UI, Revocation, Choice;
        public IntPtr File;
        public uint Action;
        public IntPtr State, Url;
        public uint Flags, Context;
        public IntPtr SignatureSettings;
    }
    [DllImport("wintrust.dll", ExactSpelling=true)]
    private static extern int WinVerifyTrust(IntPtr window, ref Guid action, ref TrustData data);
    [DllImport("wintrust.dll", ExactSpelling=true)]
    private static extern IntPtr WTHelperProvDataFromStateData(IntPtr state);
    [DllImport("wintrust.dll", ExactSpelling=true)]
    private static extern IntPtr WTHelperGetProvSignerFromChain(IntPtr provider, uint signer, bool counterSigner, uint counterIndex);
    [DllImport("wintrust.dll", ExactSpelling=true)]
    private static extern IntPtr WTHelperGetProvCertFromChain(IntPtr signer, uint index);

    private static bool IsOfficial(FileStream stream)
    {
        if (FileVersionInfo.GetVersionInfo(stream.Name).ProductName != "Gemini") return false;
        Guid policy = new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE"); // Generic Authenticode
        TrustFile file = new TrustFile {
            Size = (uint)Marshal.SizeOf(typeof(TrustFile)),
            Handle = stream.SafeFileHandle.DangerousGetHandle()
        };
        TrustData data = new TrustData {
            Size = (uint)Marshal.SizeOf(typeof(TrustData)),
            UI = 2, Choice = 1, Action = 1, // No UI, file, verify
            Flags = 0x1000 | 0x10 // Cache-only retrieval, no online revocation lookups
        };
        try
        {
            file.Path = Marshal.StringToCoTaskMemUni(stream.Name);
            data.File = Marshal.AllocHGlobal((int)file.Size);
            Marshal.StructureToPtr(file, data.File, false);
            if (WinVerifyTrust(new IntPtr(-1), ref policy, ref data) != 0) return false;
            // Read the leaf from the actual chain that Windows just verified.
            var provider = WTHelperProvDataFromStateData(data.State);
            if (provider == IntPtr.Zero) return false;
            var signer = WTHelperGetProvSignerFromChain(provider, 0, false, 0);
            if (signer == IntPtr.Zero) return false;
            var cert = WTHelperGetProvCertFromChain(signer, 0);
            if (cert == IntPtr.Zero) return false;
            // CRYPT_PROVIDER_CERT begins with a DWORD then a pointer-aligned PCCERT_CONTEXT.
            using (var leaf = new X509Certificate2(Marshal.ReadIntPtr(cert, IntPtr.Size)))
                return leaf.GetNameInfo(X509NameType.SimpleName, false) == "Google LLC";
        }
        finally
        {
            if (data.State != IntPtr.Zero)
            {
                data.Action = 2; // WTD_STATEACTION_CLOSE
                WinVerifyTrust(new IntPtr(-1), ref policy, ref data);
            }
            Marshal.FreeHGlobal(data.File);
            Marshal.FreeCoTaskMem(file.Path);
            GC.KeepAlive(stream);
        }
    }
}

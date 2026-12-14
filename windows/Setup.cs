// Build with the .NET Framework compiler included in Windows. No SDK required.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;

[assembly: AssemblyTitle("Deskfolk Setup")]
[assembly: AssemblyProduct("Deskfolk")]
[assembly: AssemblyVersion("APP_VERSION.0")]
[assembly: AssemblyFileVersion("APP_VERSION.0")]
[assembly: AssemblyInformationalVersion("APP_VERSION")]

internal static class Setup
{
    private static int Main(string[] args)
    {
        bool noShortcuts = args.Length == 1 && args[0] == "--no-shortcuts";
        if (args.Length != 0 && !noShortcuts) return 2;
        string root = Path.Combine(Path.GetTempPath(), "Deskfolk-setup-" + Guid.NewGuid());
        try
        {
            Console.WriteLine("Deskfolk APP_VERSION | Windows setup");
            Console.WriteLine("Installs for your account. Missing Node.js, Git and Codex CLI are installed via WinGet.");
            using (Stream data = Assembly.GetExecutingAssembly().GetManifestResourceStream("Deskfolk.zip"))
            using (var archive = new ZipArchive(data, ZipArchiveMode.Read))
                archive.ExtractToDirectory(root);
            string ps = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
            string script = Path.Combine(root, @"windows\Deskfolk.ps1");
            string options = "-NoProfile -ExecutionPolicy Bypass -File \"" + script + "\" Install -Bundled";
            if (noShortcuts) options += " -NoShortcuts";
            var start = new ProcessStartInfo(ps, options) { UseShellExecute = false, WorkingDirectory = root };
            using (var child = Process.Start(start))
            {
                child.WaitForExit();
                return child.ExitCode;
            }
        }
        catch (Exception e)
        {
            Console.Error.WriteLine("Setup failed. " + e.Message);
            return 1;
        }
        finally
        {
            try { if (Directory.Exists(root)) Directory.Delete(root, true); }
            catch (IOException) { Console.Error.WriteLine("Could not clean up " + root); }
            catch (UnauthorizedAccessException) { Console.Error.WriteLine("Could not clean up " + root); }
            if (!Console.IsInputRedirected && !noShortcuts)
            {
                Console.Write("Press Enter to close setup.");
                Console.ReadLine();
            }
        }
    }
}

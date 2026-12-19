using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

// O lançador portátil do Windows mantém o original aberto até o Electron sair.
internal static class ValorUpdate
{
    static void Prepare(string zip, string digest, string staged)
    {
        using (var file = File.OpenRead(zip))
        using (var sha = SHA256.Create())
        {
            var hash = BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
            if (!String.Equals(hash, digest, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException();
            file.Position = 0;
            using (var archive = new ZipArchive(file, ZipArchiveMode.Read))
            {
                if (archive.Entries.Count != 1) throw new InvalidDataException();
                var exe = archive.Entries[0];
                if (exe.FullName != "Valor HUB.exe" || exe.Length < 2 || exe.Length > 512L * 1024 * 1024)
                    throw new InvalidDataException();
                using (var input = exe.Open())
                using (var output = new FileStream(staged, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None))
                {
                    var buffer = new byte[81920];
                    int read;
                    while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
                    {
                        if (output.Length + read > exe.Length) throw new InvalidDataException();
                        output.Write(buffer, 0, read);
                    }
                    output.Flush(true);
                    output.Position = 0;
                    if (output.Length != exe.Length || output.ReadByte() != 'M' || output.ReadByte() != 'Z')
                        throw new InvalidDataException();
                }
            }
        }
    }

    static void Launch(string target)
    {
        Process.Start(new ProcessStartInfo(target) {
            UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(target)
        });
    }

    static void Cleanup(string file)
    {
        try { File.Delete(file); } catch (IOException) {} catch (UnauthorizedAccessException) {}
    }

    static int Main(string[] args)
    {
        if (args.Length != 4) return 1;
        var target = args[0];
        if (!Path.IsPathRooted(target) || !target.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)
            || !File.Exists(target) || target != Environment.GetEnvironmentVariable("PORTABLE_EXECUTABLE_FILE"))
            return 1;
        var staged = target + "." + Guid.NewGuid().ToString("N") + ".tmp";
        var backup = staged + ".bak";
        try
        {
            using (var hub = Process.GetProcessById(int.Parse(args[3])))
            {
                Prepare(args[1], args[2], staged);
                Console.WriteLine("READY");
                Console.Out.Flush();
                if (Console.ReadLine() != "APPLY" || !hub.WaitForExit(60000)) return 1;
            }
            try
            {
                // Substituição no mesmo volume, com cópia de recuperação.
                for (int i = 0; ; i++)
                {
                    try { File.Replace(staged, target, backup); break; }
                    catch (IOException) { if (i >= 150) throw; }
                    catch (UnauthorizedAccessException) { if (i >= 150) throw; }
                    Thread.Sleep(200);
                }
                Launch(target);
                Cleanup(backup);
                Cleanup(args[1]);
                return 0;
            }
            catch
            {
                if (File.Exists(backup))
                {
                    if (File.Exists(target)) File.Replace(backup, target, null);
                    else File.Move(backup, target);
                }
                Launch(target);
                MessageBox.Show("Não foi possível atualizar. O HUB voltou à versão anterior.", "Valor HUB");
                return 2;
            }
        }
        catch
        {
            return 1;
        }
        finally { Cleanup(staged); }
    }
}

// Compilador do .NET Framework do Windows, necessário só na máquina de build.
const { execFileSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

const compiler = path.join(process.env.SystemRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
mkdirSync(path.join(__dirname, "dist"), { recursive: true });
execFileSync(compiler, [
  "/nologo", "/optimize+", "/target:winexe", "/platform:x64", "/codepage:65001",
  "/reference:System.IO.Compression.dll", "/reference:System.Windows.Forms.dll",
  "/out:dist/ValorUpdate.exe", "ValorUpdate.cs",
], { cwd: __dirname, stdio: "inherit", windowsHide: true });

// Builds the Android app: node android/build.mjs   (needs the Android SDK and a JDK; downloads nothing)
import { execFileSync } from 'node:child_process';
import { rmSync, mkdirSync, cpSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
const A = import.meta.dirname, root = path.dirname(A), out = path.join(A, 'build'), J = process.env.JAVA_HOME || 'D:/dev/jdk', sdk = process.env.ANDROID_HOME || 'D:/dev/android-sdk', bt = sdk + '/build-tools/35.0.0', jar = sdk + '/platforms/android-35/android.jar';
const FEED = 'https://github.com/itripathiharsh/bijli-guide/releases';       // where the app looks for updates
const test = process.argv.find(a => a.startsWith('--feed='))?.slice(7), debug = !!test || process.argv.includes('--debug'), name = debug ? 'BijliGuide-debug.apk' : 'BijliGuide.apk';       // debug: lets a computer look inside the app while testing
const run = (c, a) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'] }), java = (...a) => run(J + '/bin/java', a), p = (...a) => path.join(out, ...a);
rmSync(out, { recursive: true, force: true }); mkdirSync(p('assets/www'), { recursive: true }); mkdirSync(p('classes'));
for (const f of ['css', 'js', 'lib', 'icons']) cpSync(path.join(root, f), p('assets/www', f), { recursive: true });
writeFileSync(p('assets/www/index.html'), readFileSync(root + '/index.html', 'utf8').replace(/<link[^>]*fonts\.googleapis[^>]*>\n/, '').replace(/<link rel="manifest"[^>]*>\n/, ''));
writeFileSync(p('assets/feed.txt'), test || FEED);
const man = readFileSync(A + '/AndroidManifest.xml', 'utf8'), version = man.match(/versionName="([\d.]+)"/)[1]; writeFileSync(p('AndroidManifest.xml'), test ? man.replace('<application ', '<application android:usesCleartextTraffic="true" ') : man);
run(bt + '/aapt2', ['compile', '--dir', A + '/res', '-o', p('res.zip')]);
run(bt + '/aapt2', ['link', ...(debug ? ['--debug-mode'] : []), '-o', p('a.apk'), '-I', jar, '--manifest', p('AndroidManifest.xml'), p('res.zip')]);
run(J + '/bin/javac', ['-encoding', 'UTF-8', '-Xlint:-options', '--release', '11', '-cp', jar, '-d', p('classes'), ...['Main', 'Update'].map(f => A + `/src/com/bijliguide/app/${f}.java`)]);
const cls = readdirSync(p('classes/com/bijliguide/app')).map(f => p('classes/com/bijliguide/app', f));
java('-cp', bt + '/lib/d8.jar', 'com.android.tools.r8.D8', '--release', '--min-api', '24', '--lib', jar, '--output', out, ...cls);
run(J + '/bin/jar', ['ufM', p('a.apk'), '-C', out, 'classes.dex', '-C', out, 'assets']);       // jar writes forward slashes; aapt2 on Windows does not
run(bt + '/zipalign', ['-f', '4', p('a.apk'), p('b.apk')]);
// A test key made only for this app. Keep the file: phones accept an update only if it is signed with the same key.
const key = A + '/test-key.jks';
if (!existsSync(key)) run(J + '/bin/keytool', ['-genkeypair', '-keystore', key, '-storepass', 'android', '-alias', 'bijli', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Bijli guide test']);
java('-jar', bt + '/lib/apksigner.jar', 'sign', '--ks', key, '--ks-pass', 'pass:android', '--out', path.join(root, name), p('b.apk'));
java('-jar', bt + '/lib/apksigner.jar', 'verify', '--min-sdk-version', '24', path.join(root, name));
rmSync(out, { recursive: true, force: true }); rmSync(root + '/' + name + '.idsig', { force: true });
const apk = readFileSync(root + '/' + name);
if (!debug) writeFileSync(root + '/version.json', JSON.stringify({ version, size: apk.length, sha256: createHash('sha256').update(apk).digest('hex'), notes: JSON.parse(readFileSync(A + '/notes.json', 'utf8')) }, null, 1) + '\n');
console.log(name, version, Math.round(statSync(root + '/' + name).size / 1024), 'KB');

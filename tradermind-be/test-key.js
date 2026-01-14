const fs = require('fs');
const path = require('path');

function parseKey(privateKey) {
    if (!privateKey) return null;
    // Remove wrapping quotes if they exist
    let key = privateKey.trim();
    if (key.startsWith('"') && key.endsWith('"')) {
        key = key.substring(1, key.length - 1);
    }
    // Unescape newlines
    key = key.replace(/\\n/g, '\n');
    return key;
}

const envPath = path.join(__dirname, '.env');
const envContent = fs.readFileSync(envPath, 'utf8');
const match = envContent.match(/GOOGLE_SHEETS_PRIVATE_KEY=(.*)/);

if (match) {
    const rawKey = match[1];
    console.log('Raw Key Start:', rawKey.substring(0, 50));
    const parsedKey = parseKey(rawKey);
    console.log('Parsed Key Start:', parsedKey.substring(0, 50));
    console.log('Has Start Tag:', parsedKey.includes('-----BEGIN PRIVATE KEY-----'));
    console.log('Has End Tag:', parsedKey.includes('-----END PRIVATE KEY-----'));
    console.log('Contains literal \\n:', parsedKey.includes('\\n'));
} else {
    console.log('No key found in .env');
}

#!/usr/bin/env node

/**
 * Excerpt Extension Validation Script
 * Checks that all required files are present and valid
 */

const fs = require('fs');
const path = require('path');

const REQUIRED_FILES = [
    'manifest.json',
    'popup/popup.html',
    'popup/popup.css',
    'popup/popup.js',
    'library/library.html',
    'library/library.css',
    'library/library.js',
    'content/content-script.js',
    'content/content-script.css',
    'icons/icon.svg'
];

const REQUIRED_ICONS = [
    'icons/icon16.png',
    'icons/icon48.png',
    'icons/icon128.png'
];

function checkFileExists(filePath) {
    try {
        fs.accessSync(filePath, fs.constants.F_OK);
        return true;
    } catch {
        return false;
    }
}

function validateManifest() {
    try {
        const manifestPath = 'manifest.json';
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

        // Check required manifest fields
        const requiredFields = [
            'manifest_version',
            'name',
            'version',
            'description',
            'permissions',
            'action',
            'content_scripts'
        ];

        for (const field of requiredFields) {
            if (!(field in manifest)) {
                console.error(`❌ Missing required field: ${field}`);
                return false;
            }
        }

        // Check manifest version
        if (manifest.manifest_version !== 3) {
            console.error('❌ Must use Manifest V3');
            return false;
        }

        // Check permissions
        const requiredPermissions = ['storage', 'scripting'];
        for (const perm of requiredPermissions) {
            if (!manifest.permissions.includes(perm)) {
                console.error(`❌ Missing required permission: ${perm}`);
                return false;
            }
        }

        const ff = JSON.parse(fs.readFileSync('manifest.firefox.json', 'utf8'));
        const gecko = ff.browser_specific_settings && ff.browser_specific_settings.gecko;
        if (!gecko || !gecko.id || !gecko.strict_min_version) {
            console.error('❌ manifest.firefox.json needs gecko.id and strict_min_version');
            return false;
        }

        console.log('✅ Manifest validation passed');
        return true;
    } catch (error) {
        console.error('❌ Manifest validation failed:', error.message);
        return false;
    }
}

function validateJavaScriptFiles() {
    const jsFiles = [
        'popup/popup.js',
        'library/library.js',
        'content/content-script.js'
    ];

    let allValid = true;

    for (const file of jsFiles) {
        try {
            // Basic syntax check by attempting to create a new Function
            const content = fs.readFileSync(file, 'utf8');
            new Function(content);
            console.log(`✅ ${file} syntax OK`);
        } catch (error) {
            console.error(`❌ ${file} syntax error:`, error.message);
            allValid = false;
        }
    }

    return allValid;
}

function main() {
    console.log('🔍 Validating Excerpt Extension...\n');

    let allChecksPass = true;

    // Check required files exist
    console.log('📁 Checking required files...');
    for (const file of REQUIRED_FILES) {
        if (checkFileExists(file)) {
            console.log(`✅ ${file}`);
        } else {
            console.error(`❌ Missing: ${file}`);
            allChecksPass = false;
        }
    }

    // Check icons (warn if placeholders exist)
    console.log('\n🎨 Checking icons...');
    for (const icon of REQUIRED_ICONS) {
        if (checkFileExists(icon)) {
            console.log(`✅ ${icon}`);
        } else if (checkFileExists(icon + '.placeholder')) {
            console.warn(`⚠️  ${icon} missing (placeholder found)`);
            console.warn(`   Generate PNG icons from icons/icon.svg`);
        } else {
            console.error(`❌ Missing: ${icon}`);
            allChecksPass = false;
        }
    }

    // Validate manifest
    console.log('\n📋 Validating manifest...');
    if (!validateManifest()) {
        allChecksPass = false;
    }

    // Validate JavaScript files
    console.log('\n💻 Validating JavaScript files...');
    if (!validateJavaScriptFiles()) {
        allChecksPass = false;
    }

    // Summary
    console.log('\n' + '='.repeat(50));
    if (allChecksPass) {
        console.log('🎉 All validation checks passed!');
        console.log('🚀 Extension is ready for testing and deployment');
    } else {
        console.log('❌ Validation failed. Please fix the issues above.');
        process.exit(1);
    }

    // Additional recommendations
    console.log('\n💡 Recommendations:');
    console.log('• Test the extension by loading it as unpacked in Chrome');
    console.log('• Test on various YouTube videos to ensure compatibility');
    console.log('• Check browser console for any runtime errors');
    console.log('• Verify bookmark creation, editing, and navigation work correctly');
}

if (require.main === module) {
    main();
}

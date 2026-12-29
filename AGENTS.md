# Koma TV releases

Every app update must include a Homebrew Channel release. Follow the README release steps, increment the app version, build a new IPK, run release.py and commit the versioned homebrew/ IPK and apps.json with the app changes. Preserve prior releases. GitHub Pages publishes the repository root on main. Do not create a separate deployment branch. Verify the deployed feed and package with python3 release.py --live before reporting a release as live. Report any blocked checks.
Run the offline legacy startup test in README.md against the extracted IPK before releasing any LG update.

For Samsung releases bump samsung/config.xml and samsung/latest.json, run python3 samsung/build.py and publish the new versioned WGT with its generated samsung/latest.json in the same commit. Preserve earlier widget versions. Run node samsung/check_store.mjs before publishing and node samsung/check_store.mjs --live afterwards to verify the signed Apps2Samsung source and widget. Keep the Worker signing identity stable.

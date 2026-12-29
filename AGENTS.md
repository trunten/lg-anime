# Koma TV releases

Every app update must include a Homebrew Channel release. Follow the README release steps, increment the app version, build a new IPK, run release.py and commit the versioned homebrew/ IPK and apps.json with the app changes. Preserve prior releases. GitHub Pages publishes the repository root on main. Do not create a separate deployment branch. Verify the deployed feed and package with python3 release.py --live before reporting a release as live. Report any blocked checks.
Run the offline legacy startup test in README.md against the extracted IPK before releasing any LG update.

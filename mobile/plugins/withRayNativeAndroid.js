const {withAndroidManifest, withAppBuildGradle, withDangerousMod, withMainApplication, withGradleProperties} = require('@expo/config-plugins');
const fs = require('fs'); const path = require('path');
module.exports = function withRayNativeAndroid(config) {
 config = withAndroidManifest(config, c => {
  const manifest = c.modResults.manifest;
  manifest['uses-permission'] = (manifest['uses-permission'] || []).filter(p => p.$['android:name'] !== 'android.permission.POST_NOTIFICATIONS' && p.$['android:name'] !== 'android.permission.SYSTEM_ALERT_WINDOW');
  manifest['uses-permission'].push({ $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' } });
  manifest['uses-permission'].push({ $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW' } });
  const app=manifest.application[0]; app.$['android:networkSecurityConfig']='@xml/ray_network_security';
  app.activity=(app.activity||[]).filter(a=>a.$['android:name']!=='.OverlayActivity');
  app.activity.push({$: {'android:name':'.OverlayActivity','android:exported':'true','android:label':'Paste to Ray','android:theme':'@style/Theme.RayTranslucent','android:launchMode':'singleTask','android:excludeFromRecents':'true'},'intent-filter': ['android.intent.action.PROCESS_TEXT','android.intent.action.SEND'].map(action=>({action:[{$:{'android:name':action}}],category:[{$:{'android:name':'android.intent.category.DEFAULT'}}],data:[{$:{'android:mimeType':'text/plain'}},{$:{'android:mimeType':'text/*'}}]}))});
  app.service=(app.service||[]).filter(s=>s.$['android:name']!=='.RayTileService' && s.$['android:name']!=='.RayBubbleService');
  app.service.push({$: {'android:name':'.RayTileService','android:label':'Paste to Ray','android:icon':'@mipmap/ic_launcher','android:permission':'android.permission.BIND_QUICK_SETTINGS_TILE','android:exported':'true'},'intent-filter':[{action:[{$:{'android:name':'android.service.quicksettings.action.QS_TILE'}}]}]});
  app.service.push({$: {'android:name':'.RayBubbleService','android:exported':'false'}});
  app.receiver=(app.receiver||[]).filter(a=>a.$['android:name']!=='.RayWidgetProvider');
  app.receiver.push({$: {'android:name':'.RayWidgetProvider','android:exported':'true'},'intent-filter':[{action:[{$:{'android:name':'android.appwidget.action.APPWIDGET_UPDATE'}}]}], 'meta-data':[{$:{'android:name':'android.appwidget.provider','android:resource':'@xml/ray_widget_info'}}]}); return c; });
 config=withMainApplication(config,c=>{c.modResults.contents=c.modResults.contents.replace('val packages = PackageList(this).packages','val packages = PackageList(this).packages\n            packages.add(RayPackage())');return c;});
 config=withGradleProperties(config,c=>{c.modResults=c.modResults.filter(p=>p.key!=='org.gradle.jvmargs');c.modResults.push({type:'property',key:'org.gradle.jvmargs',value:'-Xmx3g -XX:MaxMetaspaceSize=512m'});return c;});
 config=withAppBuildGradle(config,c=>{
  if(!c.modResults.contents.includes('com.google.mlkit:text-recognition')){
   c.modResults.contents=c.modResults.contents.replace(
    /dependencies\s*\{/,
    'dependencies {\n    implementation("com.google.mlkit:text-recognition:16.0.1")'
   );
  }
  return c;
 });
 return withDangerousMod(config,['android',async c=>{const root=c.modRequest.platformProjectRoot, pkg=c.android.package, dest=path.join(root,'app/src/main/java',...pkg.split('.'));fs.mkdirSync(dest,{recursive:true});for(const file of ['OverlayActivity.kt','RayWidgetProvider.kt','RayTileService.kt','RayBubbleService.kt','RayPackage.kt'])fs.writeFileSync(path.join(dest,file),fs.readFileSync(path.join(c.modRequest.projectRoot,'android-native',file),'utf8').replaceAll('PACKAGE_NAME',pkg));for(const dir of ['drawable','layout','xml','values']) {const target=path.join(root,'app/src/main/res',dir);fs.mkdirSync(target,{recursive:true});for(const file of fs.readdirSync(path.join(c.modRequest.projectRoot,'android-native',dir)))fs.copyFileSync(path.join(c.modRequest.projectRoot,'android-native',dir,file),path.join(target,file));}return c;}]);
};

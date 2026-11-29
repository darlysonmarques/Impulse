const fs = require("fs");
const path = require("path");

const manifestPath = "android/app/src/main/AndroidManifest.xml";
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, "utf8");
  if (!xml.includes("xmlns:tools=")) {
    xml = xml.replace("<manifest ", '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  }

  const perms = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.VIBRATE",
    "android.permission.WAKE_LOCK",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    "android.permission.SYSTEM_ALERT_WINDOW",
    "android.permission.USE_FULL_SCREEN_INTENT"
  ];

  const missing = perms.filter((p) => !xml.includes(p));
  if (missing.length > 0) {
    const tags = missing.map((p) => `<uses-permission android:name="${p}" />`).join("\n    ");
    xml = xml.replace("<application", `${tags}\n    <application`);
  }

  const javaDir = "android/app/src/main/java/com/apexpulse/app";
  fs.mkdirSync(javaDir, { recursive: true });

  const receiverCode = `package com.apexpulse.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String alarmId = intent.getStringExtra("alarm_id");
        String title = intent.getStringExtra("alarm_title");
        String time = intent.getStringExtra("alarm_time");
        Intent serviceIntent = new Intent(context, AlarmForegroundService.class);
        serviceIntent.putExtra("alarm_id", alarmId != null ? alarmId : "native");
        serviceIntent.putExtra("alarm_title", title != null ? title : "Alarme ApexPulse");
        serviceIntent.putExtra("alarm_time", time != null ? time : "");
        ContextCompat.startForegroundService(context, serviceIntent);
    }
}
`;

  const serviceCode = `package com.apexpulse.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

public class AlarmForegroundService extends Service {
    public static final String CHANNEL_ID = "apexpulse_ring_channel";
    public static boolean isRinging = false;
    public static String activeAlarmId = "";
    public static String activeTitle = "";
    public static String activeTime = "";
    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String alarmId = intent != null && intent.getStringExtra("alarm_id") != null ? intent.getStringExtra("alarm_id") : "native";
        String title = intent != null && intent.getStringExtra("alarm_title") != null ? intent.getStringExtra("alarm_title") : "Alarme ApexPulse";
        String time = intent != null && intent.getStringExtra("alarm_time") != null ? intent.getStringExtra("alarm_time") : "";
        isRinging = true;
        activeAlarmId = alarmId;
        activeTitle = title;
        activeTime = time;
        createChannel();

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(time.isEmpty() ? title : time + " - " + title)
                .setContentText("Toque para abrir o ApexPulse e confirmar o despertar")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setFullScreenIntent(pendingIntent, true)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .build();

        startForeground(777, notification);
        startRingtone();
        startVibration();
        try { startActivity(openIntent); } catch (Exception ignored) {}
        return START_STICKY;
    }

    private void startRingtone() {
        try {
            stopRingtone();
            Uri alertUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alertUri == null) alertUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            mediaPlayer.setDataSource(this, alertUri);
            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();
            mediaPlayer.start();
        } catch (Exception ignored) {}
    }

    private void stopRingtone() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void startVibration() {
        try {
            vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = {0, 600, 400, 600, 400};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) {}
    }

    private void stopVibration() {
        if (vibrator != null) {
            try { vibrator.cancel(); } catch (Exception ignored) {}
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Despertador ApexPulse", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Toque continuo do alarme em segundo plano");
                ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(ch);
            }
        }
    }

    @Override
    public void onDestroy() {
        isRinging = false;
        stopRingtone();
        stopVibration();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;

  const pluginCode = `package com.apexpulse.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeAlarm")
public class NativeAlarmPlugin extends Plugin {
    @PluginMethod
    public void syncAlarms(PluginCall call) {
        try {
            Context ctx = getContext();
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            SharedPreferences prefs = ctx.getSharedPreferences("apexpulse_alarm_ids", Context.MODE_PRIVATE);
            String oldIds = prefs.getString("ids", "");
            if (!oldIds.isEmpty()) {
                for (String s : oldIds.split(",")) {
                    if (s.isEmpty()) continue;
                    int oldReq = Integer.parseInt(s);
                    Intent cancelIntent = new Intent(ctx, AlarmReceiver.class);
                    PendingIntent cancelPi = PendingIntent.getBroadcast(ctx, oldReq, cancelIntent, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                    if (cancelPi != null && am != null) {
                        am.cancel(cancelPi);
                        cancelPi.cancel();
                    }
                }
            }
            JSArray alarms = call.getArray("alarms");
            StringBuilder savedIds = new StringBuilder();
            if (alarms != null && am != null) {
                for (int i = 0; i < alarms.length(); i++) {
                    JSONObject obj = alarms.getJSONObject(i);
                    int reqCode = obj.optInt("id", 1000 + i);
                    String alarmId = obj.optString("alarmId", "native");
                    String title = obj.optString("title", "Alarme ApexPulse");
                    String time = obj.optString("time", "");
                    long triggerAt = obj.optLong("triggerAtMillis", 0);
                    if (triggerAt <= System.currentTimeMillis()) continue;

                    Intent intent = new Intent(ctx, AlarmReceiver.class);
                    intent.putExtra("alarm_id", alarmId);
                    intent.putExtra("alarm_title", title);
                    intent.putExtra("alarm_time", time);
                    PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        Intent showIntent = new Intent(ctx, MainActivity.class);
                        PendingIntent showPi = PendingIntent.getActivity(ctx, reqCode, showIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                        am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAt, showPi), pi);
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    }
                    if (savedIds.length() > 0) savedIds.append(",");
                    savedIds.append(reqCode);
                }
            }
            prefs.edit().putString("ids", savedIds.toString()).apply();
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, AlarmForegroundService.class));
        AlarmForegroundService.isRinging = false;
        call.resolve();
    }

    @PluginMethod
    public void getActiveAlarm(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ringing", AlarmForegroundService.isRinging);
        ret.put("alarmId", AlarmForegroundService.activeAlarmId);
        ret.put("title", AlarmForegroundService.activeTitle);
        ret.put("time", AlarmForegroundService.activeTime);
        call.resolve(ret);
    }

    @PluginMethod
    public void testRingNow(PluginCall call) {
        Context ctx = getContext();
        Intent serviceIntent = new Intent(ctx, AlarmForegroundService.class);
        serviceIntent.putExtra("alarm_id", call.getString("alarmId", "test"));
        serviceIntent.putExtra("alarm_title", call.getString("title", "Teste ApexPulse"));
        serviceIntent.putExtra("alarm_time", call.getString("time", ""));
        ContextCompat.startForegroundService(ctx, serviceIntent);
        call.resolve();
    }
}
`;

  const mainActivityCode = `package com.apexpulse.app;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );
    }
}
`;

  fs.writeFileSync(path.join(javaDir, "AlarmReceiver.java"), receiverCode, "utf8");
  fs.writeFileSync(path.join(javaDir, "AlarmForegroundService.java"), serviceCode, "utf8");
  fs.writeFileSync(path.join(javaDir, "NativeAlarmPlugin.java"), pluginCode, "utf8");
  fs.writeFileSync(path.join(javaDir, "MainActivity.java"), mainActivityCode, "utf8");

  const components = [
    '    <receiver android:name=".AlarmReceiver" android:exported="false" />',
    '    <service android:name=".AlarmForegroundService" android:exported="false" android:foregroundServiceType="mediaPlayback" />'
  ].join("\n");

  if (!xml.includes("AlarmReceiver") && xml.includes("</application>")) {
    xml = xml.replace("</application>", `${components}\n    </application>`);
  }

  if (xml.includes("<activity") && !xml.includes("android:showWhenLocked")) {
    xml = xml.replace(
      "<activity",
      '<activity\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"'
    );
  }

  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("Configuracao nativa aplicada com sucesso!");
}

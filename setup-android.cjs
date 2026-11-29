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
    "android.permission.USE_FULL_SCREEN_INTENT",
    "android.permission.ACTIVITY_RECOGNITION"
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
        serviceIntent.putExtra("alarm_title", title != null ? title : "");
        serviceIntent.putExtra("alarm_time", time != null ? time : "");
        ContextCompat.startForegroundService(context, serviceIntent);
    }
}
`;

  const alarmActivityCode = `package com.apexpulse.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class AlarmActivity extends Activity {
    private String alarmId = "native";
    private String alarmTitle = "";
    private String alarmTime = "";
    private boolean isMuted = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) {
                km.requestDismissKeyguard(this, null);
            }
        }

        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
            WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WINDOW_DISPLAY
        );

        Intent src = getIntent();
        if (src != null) {
            if (src.getStringExtra("alarm_id") != null) alarmId = src.getStringExtra("alarm_id");
            if (src.getStringExtra("alarm_title") != null) alarmTitle = src.getStringExtra("alarm_title");
            if (src.getStringExtra("alarm_time") != null) alarmTime = src.getStringExtra("alarm_time");
        }
        isMuted = AlarmForegroundService.isMuted;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#09090B"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        String weekTag = getSharedPreferences("apexpulse_prefs", Context.MODE_PRIVATE)
            .getString("week_label", "SEMANA A");

        TextView badge = new TextView(this);
        badge.setText(weekTag);
        badge.setTextColor(Color.parseColor("#34D399"));
        badge.setTextSize(13f);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        badge.setLetterSpacing(0.12f);
        root.addView(badge);

        TextView timeView = new TextView(this);
        timeView.setText(alarmTime.isEmpty() ? "ALARME" : alarmTime);
        timeView.setTextColor(Color.parseColor("#F4F4F5"));
        timeView.setTextSize(64f);
        timeView.setTypeface(Typeface.DEFAULT_BOLD);
        timeView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams timeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        timeLp.topMargin = dp(16);
        root.addView(timeView, timeLp);

        if (alarmTitle != null && !alarmTitle.trim().isEmpty()) {
            TextView labelView = new TextView(this);
            labelView.setText(alarmTitle);
            labelView.setTextColor(Color.parseColor("#A1A1AA"));
            labelView.setTextSize(18f);
            labelView.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams labelLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            labelLp.topMargin = dp(8);
            labelLp.bottomMargin = dp(36);
            root.addView(labelView, labelLp);
        }

        final Button muteBtn = new Button(this);
        updateMuteButtonText(muteBtn);
        muteBtn.setTextColor(Color.parseColor("#E4E4E7"));
        muteBtn.setTextSize(13f);
        muteBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable muteBg = new GradientDrawable();
        muteBg.setColor(Color.parseColor("#18181B"));
        muteBg.setStroke(dp(1), Color.parseColor("#27272A"));
        muteBg.setCornerRadius(dp(16));
        muteBtn.setBackground(muteBg);
        LinearLayout.LayoutParams muteLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(48)
        );
        muteLp.bottomMargin = dp(18);
        muteBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                isMuted = !isMuted;
                AlarmForegroundService.setMutedState(AlarmActivity.this, isMuted);
                updateMuteButtonText(muteBtn);
            }
        });
        root.addView(muteBtn, muteLp);

        Button dismissBtn = new Button(this);
        dismissBtn.setText("CONFIRMAR DESPERTAR");
        dismissBtn.setTextColor(Color.parseColor("#09090B"));
        dismissBtn.setTextSize(16f);
        dismissBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable dismissBg = new GradientDrawable();
        dismissBg.setColor(Color.parseColor("#10B981"));
        dismissBg.setCornerRadius(dp(18));
        dismissBtn.setBackground(dismissBg);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(58)
        );
        dismissBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                stopAlarmService();
                finish();
            }
        });
        root.addView(dismissBtn, btnLp);

        Button snoozeBtn = new Button(this);
        snoozeBtn.setText("ADIAR 5 MINUTOS");
        snoozeBtn.setTextColor(Color.parseColor("#E4E4E7"));
        snoozeBtn.setTextSize(14f);
        snoozeBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable snoozeBg = new GradientDrawable();
        snoozeBg.setColor(Color.parseColor("#18181B"));
        snoozeBg.setStroke(dp(1), Color.parseColor("#27272A"));
        snoozeBg.setCornerRadius(dp(18));
        snoozeBtn.setBackground(snoozeBg);
        LinearLayout.LayoutParams snoozeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(52)
        );
        snoozeLp.topMargin = dp(14);
        snoozeBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                stopAlarmService();
                scheduleSnooze(5);
                finish();
            }
        });
        root.addView(snoozeBtn, snoozeLp);

        setContentView(root);
    }

    private void updateMuteButtonText(Button btn) {
        if (isMuted) {
            btn.setText("SOM SILENCIADO (TOQUE PARA ATIVAR)");
        } else {
            btn.setText("TOQUE ATIVO (TOQUE PARA SILENCIAR)");
        }
    }

    private void stopAlarmService() {
        stopService(new Intent(this, AlarmForegroundService.class));
        AlarmForegroundService.isRinging = false;
        AlarmForegroundService.isMuted = false;
    }

    private void scheduleSnooze(int minutes) {
        long triggerAt = System.currentTimeMillis() + minutes * 60L * 1000L;
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(this, AlarmReceiver.class);
        intent.putExtra("alarm_id", alarmId);
        intent.putExtra("alarm_title", alarmTitle);
        intent.putExtra("alarm_time", alarmTime);
        int reqCode = 90000 + (int) (System.currentTimeMillis() % 9000);
        PendingIntent pi = PendingIntent.getBroadcast(
            this, reqCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Intent showIntent = new Intent(this, AlarmActivity.class);
            PendingIntent showPi = PendingIntent.getActivity(
                this, reqCode, showIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAt, showPi), pi);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        stopAlarmService();
        super.onBackPressed();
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
    public static boolean isMuted = false;
    public static String activeAlarmId = "";
    public static String activeTitle = "";
    public static String activeTime = "";
    private static AlarmForegroundService instance;

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;

    public static void setMutedState(android.content.Context ctx, boolean muted) {
        isMuted = muted;
        if (instance != null) {
            if (muted) {
                instance.pauseRingtone();
                instance.stopVibration();
            } else {
                instance.resumeRingtone();
                instance.startVibration();
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String alarmId = intent != null && intent.getStringExtra("alarm_id") != null ? intent.getStringExtra("alarm_id") : "native";
        String title = intent != null && intent.getStringExtra("alarm_title") != null ? intent.getStringExtra("alarm_title") : "";
        String time = intent != null && intent.getStringExtra("alarm_time") != null ? intent.getStringExtra("alarm_time") : "";
        isRinging = true;
        isMuted = false;
        activeAlarmId = alarmId;
        activeTitle = title;
        activeTime = time;
        createChannel();

        Intent fullScreenIntent = new Intent(this, AlarmActivity.class);
        fullScreenIntent.putExtra("alarm_id", alarmId);
        fullScreenIntent.putExtra("alarm_title", title);
        fullScreenIntent.putExtra("alarm_time", time);
        fullScreenIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );

        PendingIntent pendingIntent = PendingIntent.getActivity(
            this, 777, fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(time.isEmpty() ? "Alarme" : time)
                .setContentText("Toque para abrir a tela do alarme")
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
        try { startActivity(fullScreenIntent); } catch (Exception ignored) {}
        return START_STICKY;
    }

    private void startRingtone() {
        try {
            releaseRingtone();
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

    private void pauseRingtone() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.pause();
            } catch (Exception ignored) {}
        }
    }

    private void resumeRingtone() {
        try {
            if (mediaPlayer != null) {
                mediaPlayer.start();
            } else {
                startRingtone();
            }
        } catch (Exception ignored) {
            startRingtone();
        }
    }

    private void releaseRingtone() {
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
        isMuted = false;
        instance = null;
        releaseRingtone();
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

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "NativeAlarm")
public class NativeAlarmPlugin extends Plugin implements SensorEventListener {
    private SensorManager sensorManager;
    private Sensor stepCounterSensor;
    private float latestStepCounter = -1f;
    private boolean stepListenerRegistered = false;

    @PluginMethod
    public void syncAlarms(PluginCall call) {
        try {
            Context ctx = getContext();
            String weekLabel = call.getString("weekLabel", "SEMANA A");
            ctx.getSharedPreferences("apexpulse_prefs", Context.MODE_PRIVATE)
               .edit().putString("week_label", weekLabel).apply();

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
                    String title = obj.optString("title", "");
                    String time = obj.optString("time", "");
                    long triggerAt = obj.optLong("triggerAtMillis", 0);
                    if (triggerAt <= System.currentTimeMillis()) continue;

                    Intent intent = new Intent(ctx, AlarmReceiver.class);
                    intent.putExtra("alarm_id", alarmId);
                    intent.putExtra("alarm_title", title);
                    intent.putExtra("alarm_time", time);
                    PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        Intent showIntent = new Intent(ctx, AlarmActivity.class);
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
    public void setMuted(PluginCall call) {
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        AlarmForegroundService.setMutedState(getContext(), muted);
        call.resolve();
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, AlarmForegroundService.class));
        AlarmForegroundService.isRinging = false;
        AlarmForegroundService.isMuted = false;
        call.resolve();
    }

    @PluginMethod
    public void getActiveAlarm(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ringing", AlarmForegroundService.isRinging);
        ret.put("muted", AlarmForegroundService.isMuted);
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
        serviceIntent.putExtra("alarm_title", call.getString("title", ""));
        serviceIntent.putExtra("alarm_time", call.getString("time", ""));
        ContextCompat.startForegroundService(ctx, serviceIntent);
        call.resolve();
    }

    @PluginMethod
    public void startStepSensor(PluginCall call) {
        try {
            Context ctx = getContext();
            Activity act = getActivity();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && act != null) {
                if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACTIVITY_RECOGNITION)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, 701);
                }
            }
            if (sensorManager == null) {
                sensorManager = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
            }
            if (sensorManager != null && stepCounterSensor == null) {
                stepCounterSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
            }
            if (stepCounterSensor != null && !stepListenerRegistered) {
                stepListenerRegistered = sensorManager.registerListener(
                    this,
                    stepCounterSensor,
                    SensorManager.SENSOR_DELAY_NORMAL
                );
            }
            JSObject ret = new JSObject();
            ret.put("available", stepCounterSensor != null && stepListenerRegistered);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("available", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getSensorSteps(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("counterTotal", latestStepCounter >= 0 ? Math.round(latestStepCounter) : -1);
        call.resolve(ret);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event != null && event.sensor != null && event.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
            if (event.values != null && event.values.length > 0) {
                latestStepCounter = event.values[0];
            }
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}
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
  fs.writeFileSync(path.join(javaDir, "AlarmActivity.java"), alarmActivityCode, "utf8");
  fs.writeFileSync(path.join(javaDir, "AlarmForegroundService.java"), serviceCode, "utf8");
  fs.writeFileSync(path.join(javaDir, "NativeAlarmPlugin.java"), pluginCode, "utf8");
  fs.writeFileSync(path.join(javaDir, "MainActivity.java"), mainActivityCode, "utf8");

  const components = [
    '    <activity android:name=".AlarmActivity" android:exported="false" android:showWhenLocked="true" android:turnScreenOn="true" android:launchMode="singleTop" android:theme="@android:style/Theme.Black.NoTitleBar.Fullscreen" />',
    '    <receiver android:name=".AlarmReceiver" android:exported="false" />',
    '    <service android:name=".AlarmForegroundService" android:exported="false" android:foregroundServiceType="mediaPlayback" />'
  ].join("\n");

  if (!xml.includes("AlarmActivity") && xml.includes("</application>")) {
    xml = xml.replace("</application>", `${components}\n    </application>`);
  }

  if (xml.includes("<activity") && !xml.includes("android:showWhenLocked")) {
    xml = xml.replace(
      "<activity",
      '<activity\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"'
    );
  }

  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("Configuracao nativa v8 aplicada com sucesso!");
}

package com.stoopidtv.numbergarden.update;

import java.util.Calendar;

/** Pure time helpers for the America/Chicago overnight update window. */
public final class OvernightWindow {
    private OvernightWindow() {}

    /**
     * Delay until the next preferred run inside 1:00–5:00 AM America/Chicago
     * (targets 2:00 AM; if already inside the window after 2 AM, returns a short delay).
     */
    public static long millisUntilNextTarget() {
        return millisUntilNextTarget(Calendar.getInstance(UpdateConfig.ZONE));
    }

    static long millisUntilNextTarget(Calendar now) {
        Calendar target = (Calendar) now.clone();
        target.set(Calendar.HOUR_OF_DAY, UpdateConfig.TARGET_HOUR);
        target.set(Calendar.MINUTE, 0);
        target.set(Calendar.SECOND, 0);
        target.set(Calendar.MILLISECOND, 0);

        int hour = now.get(Calendar.HOUR_OF_DAY);
        boolean inWindow = hour >= UpdateConfig.WINDOW_START_HOUR && hour < UpdateConfig.WINDOW_END_HOUR;
        if (inWindow && !now.after(target)) {
            return Math.max(5_000L, target.getTimeInMillis() - now.getTimeInMillis());
        }
        if (inWindow && now.after(target)) {
            return 5_000L;
        }
        if (!now.before(target)) {
            target.add(Calendar.DAY_OF_YEAR, 1);
        }
        return Math.max(5_000L, target.getTimeInMillis() - now.getTimeInMillis());
    }
}

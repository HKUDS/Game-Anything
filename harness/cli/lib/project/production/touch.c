#include "handheld.h"
GAPoint gaAndroid(const AInputEvent *e,size_t i,double l,double t,double w,double h) {
    if (!e || AInputEvent_getType(e)!=AINPUT_EVENT_TYPE_MOTION || i>=AMotionEvent_getPointerCount(e))
        return (GAPoint){0,0,false};
    return gaPoint(AMotionEvent_getX(e,i),AMotionEvent_getY(e,i),l,t,w,h);
}

// NDK r26 thermal.h uses the C++ enum spelling in C declarations.
typedef enum AThermalStatus AThermalStatus;
#include <android/thermal.h>
int gaAndroidStatus(void) {
    AThermalManager *manager=AThermal_acquireManager();
    if (!manager) return -1;
    int status=AThermal_getCurrentThermalStatus(manager);
    AThermal_releaseManager(manager);
    return status;
}

int gaAndroidPointer(const AInputEvent *e,size_t i) {
    if (!e || AInputEvent_getType(e)!=AINPUT_EVENT_TYPE_MOTION || i>=AMotionEvent_getPointerCount(e))
        return -1;
    return AMotionEvent_getPointerId(e,i);
}

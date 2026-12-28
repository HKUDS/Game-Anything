#import "handheld.h"
GAPoint gaIOS(UITouch *touch,UIView *view) {
    if (!touch || !view) return (GAPoint){0,0,false};
    CGRect r=UIEdgeInsetsInsetRect(view.bounds,view.safeAreaInsets);
    CGPoint p=[touch locationInView:view];
    return gaPoint(p.x,p.y,r.origin.x,r.origin.y,r.size.width,r.size.height);
}
int gaIOSCap(double idle) {
    UIDevice *device=[UIDevice currentDevice];
    NSProcessInfo *info=[NSProcessInfo processInfo];
    return gaCap(idle,(int)(device.batteryLevel*100),device.batteryState==UIDeviceBatteryStateCharging,
        info.lowPowerModeEnabled || info.thermalState>=NSProcessInfoThermalStateSerious);
}

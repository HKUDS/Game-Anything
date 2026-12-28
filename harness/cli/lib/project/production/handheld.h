#pragma once
#include <stdbool.h>
typedef struct { double x,y; bool inside; } GAPoint;
typedef struct { int fps,eco; double idle; int battery; } GABudget;
static const GABudget budget = {@limits@};
static inline GAPoint gaPoint(double x,double y,double left,double top,double width,double height) {
    if (!(width>0 && height>0)) return (GAPoint){0,0,false};
    double u=(x-left)/width, v=(y-top)/height;
    return (GAPoint){u,v,u>=0 && v>=0 && u<1 && v<1};
}
static inline int gaCap(double idle,int percent,bool charging,bool thermal) {
    return thermal || idle>=budget.idle || (!charging && percent>=0 && percent<=budget.battery)
        ? budget.eco : budget.fps;
}
#ifdef __ANDROID__
#include <android/input.h>
int gaAndroidStatus(void);
int gaAndroidPointer(const AInputEvent *,size_t);
GAPoint gaAndroid(const AInputEvent *,size_t,double,double,double,double);
#endif
#ifdef __OBJC__
#import <UIKit/UIKit.h>
GAPoint gaIOS(UITouch *,UIView *);
int gaIOSCap(double);
#endif

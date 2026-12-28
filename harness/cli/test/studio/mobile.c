#include "handheld.h"
#include <assert.h>
int main(void){
    for(int i=0;i<1000;i++){
        GAPoint p=gaPoint(i,250,100,50,800,400);
        assert(p.inside==(i>=100 && i<900));
        assert(p.y==0.5);
    }
    assert(!gaPoint(0,0,0,0,0,1).inside);
    assert(gaCap(0,19,false,false)==30);
    assert(gaCap(0,19,true,false)==60);
    assert(gaCap(0,-1,false,true)==30);
    assert(gaCap(16,-1,false,false)==30);
    return 0;
}

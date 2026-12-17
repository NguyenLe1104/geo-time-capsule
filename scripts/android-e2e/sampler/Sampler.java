package lab.geoqa.sampling;
import android.app.Activity;
import android.location.Location;
import android.location.LocationManager;
import android.location.LocationListener;
import android.os.Bundle;
import android.widget.TextView;
// Receive simulated LDPlayer samples in the foreground. No network, storage or location logging.
public final class Sampler extends Activity implements LocationListener {
    private LocationManager service;
    private TextView label;
    private int count;
    public void onCreate(Bundle state) {
        super.onCreate(state);
        label = new TextView(this);
        label.setText("Waiting for a sample");
        setContentView(label);
        service=(LocationManager)getSystemService(LOCATION_SERVICE);
    }
    public void onResume() {
        super.onResume();
        service.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000,0,this);
    }
    public void onPause() {
        service.removeUpdates(this);
        super.onPause();
    }
    public void onLocationChanged(Location loc){ label.setText("GPS samples " + (++count)); }
    public void onStatusChanged(String p,int s,Bundle b) {}
    public void onProviderEnabled(String p){}
    public void onProviderDisabled(String p){}
}

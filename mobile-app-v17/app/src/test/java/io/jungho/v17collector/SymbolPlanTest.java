package io.jungho.v17collector;
import org.junit.Test;
import static org.junit.Assert.*;
public class SymbolPlanTest {
 @Test public void membershipBounds(){
  assertTrue(Collector.validSymbols(new String[]{"0167B0","0229F0","003280","321370"}));
  assertFalse(Collector.validSymbols(new String[]{"0167B0","0167B0"}));
  assertFalse(Collector.validSymbols(new String[]{"bad!"}));
  assertFalse(Collector.validSymbols(new String[0]));
  String[] tooMany=new String[21];for(int i=0;i<21;i++)tooMany[i]=String.format(java.util.Locale.ROOT,"%06d",i);
  assertFalse(Collector.validSymbols(tooMany));
 }
}

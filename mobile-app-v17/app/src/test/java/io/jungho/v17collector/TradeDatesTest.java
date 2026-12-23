package io.jungho.v17collector;
import org.junit.Test;
import java.time.LocalDate;
import static org.junit.Assert.*;
public class TradeDatesTest {
 @Test public void previousWeekday(){assertEquals("20261222",TradeDates.previousWeekday(LocalDate.of(2026,12,23)));assertEquals("20261218",TradeDates.previousWeekday(LocalDate.of(2026,12,21)));}
 @Test public void disallowInvalid(){LocalDate today=LocalDate.of(2026,12,23);assertTrue(TradeDates.valid("20261222",today));for(String d:new String[]{"20261223","20261224","20261220","20260230","2026-12-22"})assertFalse(d,TradeDates.valid(d,today));}
}

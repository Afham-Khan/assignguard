import java.util.HashMap;
import java.util.Map;

/**
 * Lab 3 - count how often each word appears in a sentence.
 */
public class WordFrequency {

    public static Map<String, Integer> count(String sentence) {
        Map<String, Integer> counts = new HashMap<>();
        for (String word : sentence.toLowerCase().split("\\W+")) {
            if (word.isEmpty()) {
                continue;
            }
            counts.put(word, counts.getOrDefault(word, 0) + 1);
        }
        return counts;
    }

    public static void main(String[] args) {
        String text = "the cat sat on the mat and the dog sat too";
        Map<String, Integer> result = count(text);
        for (Map.Entry<String, Integer> entry : result.entrySet()) {
            System.out.println(entry.getKey() + " = " + entry.getValue());
        }
    }
}
